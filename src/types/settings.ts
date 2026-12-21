export type WallpaperResolution = '4k' | '1080p' | '720p' | 'mobile' | 'custom';

export type GlassQuality = 'performance' | 'quality';

export type ColorOption = {
    name: string;
    rgb: string; // RGB值，如 "0, 0, 0"
    preview: string; // 预览色，如 "#000000"
};
