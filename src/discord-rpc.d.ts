declare module 'discord-rpc' {
	export interface Presence {
		details?: string;
		state?: string;
		startTimestamp?: number | Date;
		endTimestamp?: number | Date;
		largeImageKey?: string;
		largeImageText?: string;
		smallImageKey?: string;
		smallImageText?: string;
		instance?: boolean;
		partySize?: number;
		partyMax?: number;
		matchSecret?: string;
		joinSecret?: string;
		spectateSecret?: string;
		buttons?: { label: string; url: string }[];
	}

	export interface ClientOptions {
		transport?: 'ipc' | 'websocket';
	}

	export class Client {
		constructor(options?: ClientOptions);
		login(options: { clientId: string }): Promise<string>;
		setActivity(activity?: Presence): Promise<any>;
		clearActivity(): Promise<any>;
		destroy(): Promise<void>;
		on(event: 'ready', listener: () => void): this;
		on(event: 'disconnected', listener: () => void): this;
		on(event: 'error', listener: (err: Error) => void): this;
		removeAllListeners(): this;
	}
}
