import { OnModuleDestroy } from '@nestjs/common';
export type LoginAccount = {
    passwordHash: string;
    hasRegistration: boolean;
};
export declare class AuthRepository implements OnModuleDestroy {
    private pool;
    findByEmail(email: string): Promise<LoginAccount | undefined>;
    onModuleDestroy(): Promise<void>;
    private connection;
}
