// Google Identity Services(accounts.google.com/gsi/client)에서 쓰는 부분만 적었다.
interface GsiCredentialResponse {
  credential: string;
}

interface Window {
  google?: {
    accounts: {
      id: {
        initialize(options: {
          client_id: string;
          callback: (response: GsiCredentialResponse) => void;
          auto_select?: boolean;
        }): void;
        renderButton(parent: HTMLElement, options: Record<string, string>): void;
        prompt(): void;
        disableAutoSelect(): void;
      };
    };
  };
}
