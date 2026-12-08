import { z } from 'zod';
export declare const loginSchema: z.ZodPipe<z.ZodObject<{
    email: z.ZodUnknown;
    password: z.ZodUnknown;
}, z.core.$strict>, z.ZodTransform<LoginBody, {
    email: unknown;
    password: unknown;
}>>;
export type LoginBody = {
    email: string;
    password: string;
};
