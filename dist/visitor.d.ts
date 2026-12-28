import type { Visitor } from './checker.ts';
import type { IpHeader } from './constants.ts';
/** The parts of Payload's request the plugin reads (PayloadRequest). */
export interface RequestLike {
    payloadAPI?: string;
    user?: {
        collection?: unknown;
    } | null;
    headers?: {
        get(name: string): string | null;
    };
    payload?: {
        config?: {
            admin?: {
                user?: unknown;
            };
        };
        collections?: Record<string, {
            config?: {
                access?: {
                    admin?: unknown;
                };
            };
        } | undefined>;
    };
}
export declare function visitorOf(req: RequestLike, header: IpHeader | undefined, isVisitor: ((req: unknown) => boolean | Promise<boolean>) | undefined): Promise<Visitor | null>;
