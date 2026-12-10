import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { from, type Observable, switchMap } from 'rxjs';
import {
  MAX_REGISTRATION_FILE_BYTES,
  type UploadedPart,
} from './registration.schema.js';

export const MULTIPART_BODY_LIMIT_BYTES = (MAX_REGISTRATION_FILE_BYTES + 1) * 6;

type MultipartRequest = AsyncIterable<Buffer | string | Uint8Array> & {
  headers?: {
    'content-type'?: string | string[];
  };
  body?: unknown;
};

type MultipartParts = Record<string, string | UploadedPart>;

@Injectable()
export class RegistrationMultipartInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<MultipartRequest>();
    const contentType = headerValue(request.headers?.['content-type']);
    if (!contentType?.toLowerCase().startsWith('multipart/form-data')) {
      return next.handle();
    }
    return from(readMultipart(request, contentType)).pipe(
      switchMap((parts) => {
        request.body = parts;
        return next.handle();
      }),
    );
  }
}

export async function readMultipart(
  request: AsyncIterable<Buffer | string | Uint8Array>,
  contentType: string,
): Promise<MultipartParts> {
  const body = await readBody(request, MULTIPART_BODY_LIMIT_BYTES);
  return parseMultipartBody(body, contentType);
}

export function parseMultipartBody(
  body: Buffer,
  contentType: string,
): MultipartParts {
  const boundary = boundaryOf(contentType);
  const delimiter = Buffer.from(`--${boundary}`);
  const positions = delimiterPositions(body, delimiter);
  const parts: MultipartParts = {};
  for (let index = 0; index < positions.length - 1; index += 1) {
    const start = positions[index] + delimiter.length;
    if (body[start] === 45 && body[start + 1] === 45) {
      continue;
    }
    const part = body.subarray(
      skipLineBreak(body, start),
      trimLineBreak(body, positions[index + 1]),
    );
    const parsed = parsePart(part);
    if (parsed) {
      parts[parsed.name] = parsed.value;
    }
  }
  return parts;
}

async function readBody(
  request: AsyncIterable<Buffer | string | Uint8Array>,
  limit: number,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > limit) {
      throw new Error('O parser recebeu um corpo maior do que o limite.');
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

function boundaryOf(contentType: string): string {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  const boundary = (match?.[1] ?? match?.[2])?.trim();
  if (!boundary) {
    throw new Error('O multipart não informou boundary.');
  }
  return boundary;
}

function delimiterPositions(body: Buffer, delimiter: Buffer): number[] {
  const positions: number[] = [];
  let cursor = 0;
  while (cursor < body.length) {
    const found = body.indexOf(delimiter, cursor);
    if (found === -1) {
      break;
    }
    positions.push(found);
    cursor = found + delimiter.length;
  }
  return positions;
}

function parsePart(
  part: Buffer,
): { name: string; value: string | UploadedPart } | undefined {
  const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
  if (headerEnd === -1) {
    return undefined;
  }
  const header = part.subarray(0, headerEnd).toString('utf8');
  const name = /name="([^"]*)"/.exec(header)?.[1];
  if (!name) {
    return undefined;
  }
  const content = Buffer.from(part.subarray(headerEnd + 4));
  const filename = /filename="([^"]*)"/.exec(header)?.[1];
  if (filename === undefined) {
    return { name, value: content.toString('utf8') };
  }
  const mimeType =
    /content-type:\s*([^\r\n;]+)/i.exec(header)?.[1]?.trim().toLowerCase() ??
    '';
  return {
    name,
    value: { filename, mimeType, content },
  };
}

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function skipLineBreak(body: Buffer, start: number): number {
  if (body[start] === 13 && body[start + 1] === 10) {
    return start + 2;
  }
  return start;
}

function trimLineBreak(body: Buffer, end: number): number {
  if (end >= 2 && body[end - 2] === 13 && body[end - 1] === 10) {
    return end - 2;
  }
  return end;
}
