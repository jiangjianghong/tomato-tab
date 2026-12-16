import { createContext, useContext, useState, useEffect, ReactNode, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './SupabaseAuthContext';
import { useUserProfile } from './UserProfileContext';
import { supabase } from '@/lib/supabase';

type Role = 'user' | 'admin' | 'super_admin';

interface AdminContextType {
    isAdmin: boolean;
    isSuperAdmin: boolean;
    adminLoading: boolean;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function useAdmin() {
    const context = useContext(AdminContext);
    if (context === undefined) {
        throw new Error('useAdmin must be used within an AdminProvider');
    }
    return context;
}

interface AdminProviderProps {
    children: ReactNode;
}

export function AdminProvider({ children }: AdminProviderProps) {
    const { pathname } = useLocation();
    const { currentUser, loading: authLoading } = useAuth();
    const { userProfile, loading: profileLoading } = useUserProfile();
    const [role, setRole] = useState<Role | null>(null);
    const [adminLoading, setAdminLoading] = useState(true);

    const isAdminRoute = pathname.startsWith('/admin');

    useEffect(() => {
        // 等 auth 完成
        if (authLoading) return;

        // 未登录：直接清空角色
        if (!currentUser?.id) {
            setRole(null);
            setAdminLoading(false);
            return;
        }

        // 非管理后台路由：直接复用 UserProfileContext 中的 role，避免首页每次打开多发一次 user_profiles 请求
        if (!isAdminRoute) {
            if (userProfile?.id === currentUser.id && userProfile.role) {
                setRole(userProfile.role);
                setAdminLoading(false);
            } else {
                setRole('user');
                setAdminLoading(profileLoading);
            }
            return;
        }

        // 进入 /admin 路由时向服务端实时校验一次角色权限
        let cancelled = false;
        setAdminLoading(true);

        (async () => {
            try {
                const { data, error } = await supabase
                    .from('user_profiles')
                    .select('role')
                    .eq('id', currentUser.id)
                    .maybeSingle();

                if (cancelled) return;

                if (error) {
                    console.warn('Failed to load user role:', error.message);
                    setRole(null);
                } else {
                    setRole((data?.role as Role) ?? 'user');
                }
            } catch (err) {
                if (!cancelled) {
                    console.warn('Failed to load user role:', err);
                    setRole(null);
                }
            } finally {
                if (!cancelled) setAdminLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [currentUser?.id, authLoading, isAdminRoute, userProfile?.id, userProfile?.role, profileLoading]);

    const isAdmin = useMemo(() => role === 'admin' || role === 'super_admin', [role]);
    const isSuperAdmin = useMemo(() => role === 'super_admin', [role]);

    const value = useMemo<AdminContextType>(() => ({
        isAdmin,
        isSuperAdmin,
        adminLoading,
    }), [isAdmin, isSuperAdmin, adminLoading]);

    return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}
