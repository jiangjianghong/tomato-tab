import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/SupabaseAuthContext';

export default function ResetPassword() {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();
  const { updatePassword } = useAuth();

  // 检查是否有有效的重置令牌
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || !hash.includes('type=recovery')) {
      setError('无效的密码重置链接，请重新申请');
    }
  }, []);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // 验证密码
    if (!newPassword || !confirmPassword) {
      setError('请填写完整信息');
      return;
    }

    if (newPassword.length < 6) {
      setError('密码至少需要6位字符');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    setLoading(true);

    try {
      await updatePassword(newPassword);
      setSuccess(true);

      // 3秒后跳转到首页
      setTimeout(() => {
        navigate('/');
      }, 3000);
    } catch (err) {
      console.error('重置密码失败:', err);
      setError((err as Error).message || '重置密码失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center acrylic-mica-bg p-4">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          data-acrylic-specular=""
          className="relative acrylic-surface rounded-2xl p-8 max-w-md w-full"
        >
          <div className="text-center">
            <div className="w-16 h-16 bg-green-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fa-solid fa-check text-green-500 text-2xl"></i>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">密码重置成功！</h2>
            <p className="text-slate-600 dark:text-slate-300 mb-6">
              您的密码已成功重置，即将跳转到首页...
            </p>
            <div className="flex items-center justify-center space-x-2 text-sm text-slate-500 dark:text-slate-400">
              <i className="fa-solid fa-spinner fa-spin"></i>
              <span>正在跳转...</span>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center acrylic-mica-bg p-4">
      <motion.div
        initial={{ scale: 0.8, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', damping: 20, stiffness: 300 }}
        data-acrylic-specular=""
        className="relative acrylic-surface rounded-2xl p-8 max-w-md w-full"
      >
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fa-solid fa-key text-blue-500 text-2xl"></i>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 mb-2">重置密码</h1>
          <p className="text-slate-600 dark:text-slate-300">请输入您的新密码</p>
        </div>

        {error && (
          <div className="mb-6 p-4 acrylic-subpanel bg-red-500/10 border-red-400/40 rounded-xl">
            <div className="flex items-center space-x-2">
              <i className="fa-solid fa-exclamation-circle text-red-500"></i>
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleResetPassword} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
              新密码
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-4 py-3 acrylic-input text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none"
              placeholder="请输入新密码（至少6位）"
              disabled={loading}
              minLength={6}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
              确认新密码
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-3 acrylic-input text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none"
              placeholder="请再次输入新密码"
              disabled={loading}
              minLength={6}
            />
          </div>

          <button
            type="submit"
            disabled={loading || !newPassword || !confirmPassword}
            className="w-full bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 disabled:from-gray-400 disabled:to-gray-500 text-white py-3 px-4 rounded-xl font-medium transition-all shadow-lg hover:shadow-xl transform hover:scale-[1.02] disabled:transform-none"
          >
            {loading ? (
              <span className="flex items-center justify-center space-x-2">
                <i className="fa-solid fa-spinner fa-spin"></i>
                <span>重置中...</span>
              </span>
            ) : (
              <span className="flex items-center justify-center space-x-2">
                <i className="fa-solid fa-check"></i>
                <span>确认重置</span>
              </span>
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => navigate('/')}
            className="px-4 py-1.5 text-sm text-blue-600 dark:text-blue-400 rounded-lg acrylic-btn"
          >
            返回首页
          </button>
        </div>
      </motion.div>
    </div>
  );
}
