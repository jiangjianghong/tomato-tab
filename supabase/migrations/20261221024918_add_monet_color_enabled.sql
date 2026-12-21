-- 新增莫奈壁纸动态取色开关列（纯增量，不影响存量数据）
ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS monet_color_enabled BOOLEAN DEFAULT false;
