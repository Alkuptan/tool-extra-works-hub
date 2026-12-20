import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";

/**
 * The register's database functions (0007_register_rules.sql) refuse a change
 * with a plain-language message written for the person at the screen, e.g.
 * "Progress cannot go below 35%, the figure this case started the month with. …"
 *
 * fromError() deliberately hides raw database messages behind generic ones, so
 * those sentences would be lost. This turns such an error into the matching
 * AppError carrying the sentence. Postgres' own wording (RLS, privileges) is
 * never passed through.
 */
export function toRuleError(error: { code?: string; message?: string }): unknown {
  const message = error.message ?? "";
  const isOurs =
    message.length > 0 &&
    message.length < 200 &&
    !/row-level security|permission denied|violates|syntax|relation|column|function/i.test(message);
  if (!isOurs) return error;
  if (error.code === "42501") return new ForbiddenError(message);
  if (error.code === "23514") return new ValidationError(null, message);
  if (error.code === "P0002") return new NotFoundError(message);
  return error;
}
