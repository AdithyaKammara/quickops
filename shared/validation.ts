import { z } from 'zod';
import { SKILLS } from './types.ts';

/**
 * The one definition of a valid new request, used by the API and the form.
 * Unknown keys are rejected, so a caller cannot believe it set `id`,
 * `createdAt` or an assignee when the server ignored them.
 */
export const newRequestSchema = z.strictObject({
  title: z
    .string('Enter a title.')
    .trim()
    .min(3, 'Title must be at least 3 characters.')
    .max(120, 'Title must be 120 characters or fewer.'),
  priority: z.literal([1, 2, 3], 'Priority must be 1, 2 or 3.'),
  skill: z.enum(SKILLS, `Skill must be one of: ${SKILLS.join(', ')}.`),
  effortPoints: z
    .int('Effort must be a whole number from 1 to 5.')
    .min(1, 'Effort must be a whole number from 1 to 5.')
    .max(5, 'Effort must be a whole number from 1 to 5.'),
});

export type NewRequest = z.infer<typeof newRequestSchema>;

/** First message per field. Problems with the body itself are keyed `body`. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) fields[key] ??= 'This field is not accepted.';
    } else {
      fields[String(issue.path[0] ?? 'body')] ??= issue.message;
    }
  }
  return fields;
}
