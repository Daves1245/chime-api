export interface User {
    id: string;
    username: string;
    display_name?: string;
    avatar_url?: string;
}

export interface Server {
    id: string;
    name: string;
    ip: string;
    port: number;
    users: string[];
    channels: string[];
}

export interface Channel {
    id: string;
    name: string;
    server_id: string;
}