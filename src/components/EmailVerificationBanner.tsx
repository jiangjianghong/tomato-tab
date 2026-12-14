import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/SupabaseAuthContext';

export default function EmailVerificationBanner() {
  const { currentUser, sendVerificationEmail, reloadUser, logout } = useAuth();
  const [loading, setLoading] = useState(false);
  const [isCheckingVerification, setIsCheckingVerification] = useState(false);

  // 如果用户未登录或邮箱已验证，不显示横幅
  if (!currentUser || currentUser.email_confirmed_at) {
    return null;
  }

  const handleResendVerification = async () => {
    setLoading(true);
    try {
      await sendVerificationEmail();
      alert('✅ 验证邮件已发送！请检查您的邮箱（包括垃圾邮件文件夹）');
    } catch (error) {
      alert('❌ 发送失败，请稍后重试');
      console.error('发送验证邮件失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setIsCheckingVerification(true);
    try {
      await reloadUser();
      // 刷新页面以更新状态
      window.location.reload();
    } catch (error) {
      console.error('检查验证状态失败:', error);
    } finally {
      setIsCheckingVerification(false);
    }
  };

  const handleLogout = async () => {
    if (confirm('确定要登出吗？您可以稍后验证邮箱后重新登录。')) {
      await logout();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -50 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed top-0 left-0 right-0 z-50 acrylic-elevated border-b border-amber-400/40"
    >
      <div className="container mx-auto px-4 py-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center space-x-2">
            <i className="fa-solid fa-envelope-open-text text-xl text-amber-500"></i>
            <div>
              <p className="font-medium text-slate-900 dark:text-slate-100">请验证您的邮箱地址</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                我们已向 <strong>{currentUser.email}</strong> 发送了验证链接
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleResendVerification}
              disabled={loading}
              className="acrylic-btn text-slate-800 dark:text-slate-100 disabled:opacity-50 px-3 py-1 rounded-lg text-sm font-medium"
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin mr-1"></i>
                  发送中...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-paper-plane mr-1"></i>
                  重新发送
                </>
              )}
            </button>

            <button
              onClick={handleCheckVerification}
              disabled={isCheckingVerification}
              className="bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-400 text-white px-3 py-1 rounded-lg text-sm font-medium transition-colors"
            >
              {isCheckingVerification ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin mr-1"></i>
                  检查中...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check-circle mr-1"></i>
                  已验证
                </>
              )}
            </button>

            <button
              onClick={handleLogout}
              className="acrylic-btn text-red-600 dark:text-red-400 px-3 py-1 rounded-lg text-sm font-medium"
            >
              <i className="fa-solid fa-sign-out-alt mr-1"></i>
              登出
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
