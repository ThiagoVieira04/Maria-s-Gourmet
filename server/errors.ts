export class HttpError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, code?: string, details?: unknown): never {
  throw new HttpError(400, message, code, details);
}

export function notFound(message = "Não encontrado."): never {
  throw new HttpError(404, message, "NOT_FOUND");
}

export function conflict(message: string, code?: string): never {
  throw new HttpError(409, message, code);
}
