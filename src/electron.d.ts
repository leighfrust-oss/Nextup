export interface NextupBridge {
  isElectron: true;
  notify(title: string, body: string, itemId?: string): void;
  setCloseToTray(value: boolean): void;
  getAutoLaunch(): Promise<boolean>;
  setAutoLaunch(value: boolean): Promise<boolean>;
  openExternal(url: string): void;
  version(): Promise<string>;
  onNavigate(cb: (payload: { itemId: string }) => void): () => void;
  onAction(cb: (action: string) => void): () => void;
}

declare global {
  interface Window {
    nextup?: NextupBridge;
  }
}
