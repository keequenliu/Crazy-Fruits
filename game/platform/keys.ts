export type RemoteKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';

const KEY_MAP: Record<string, RemoteKey> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'ok',
  ' ': 'ok',
  Escape: 'back',
  Backspace: 'back',
};

type Handler = (key: RemoteKey) => void;

/** 遥控器和键盘按键。同一时刻只有一个场景接收。 */
export class RemoteKeys {
  private handler: Handler | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      const key = KEY_MAP[e.key];
      if (!key) return;
      e.preventDefault();
      if (e.repeat && (key === 'ok' || key === 'back')) return;
      this.emit(key);
    });
  }

  emit(key: RemoteKey): void {
    this.handler?.(key);
  }

  /** 返回注销函数。 */
  listen(handler: Handler): () => void {
    this.handler = handler;
    return () => {
      if (this.handler === handler) this.handler = null;
    };
  }
}
