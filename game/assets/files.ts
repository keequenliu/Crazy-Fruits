/** 打包进应用的资源文件。键为去掉目录和扩展名的文件名，值为地址。 */
function byName(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.\w+$/g, ''), url]));
}

export const ART = byName(import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' }));
export const BACKGROUND_FILES = byName(import.meta.glob<string>('./backgrounds/*.webp', { eager: true, query: '?url', import: 'default' }));
export const THUMBS = byName(import.meta.glob<string>('./backgrounds/thumbs/*.webp', { eager: true, query: '?url', import: 'default' }));
export const MUSIC = byName(import.meta.glob<string>('./music/*.ogg', { eager: true, query: '?url', import: 'default' }));
export const SFX = byName(import.meta.glob<string>('./sfx/*.ogg', { eager: true, query: '?url', import: 'default' }));
export const TITLE_FONT_FILE = new URL('./fonts/zcool-kuaile.woff2', import.meta.url).href;
