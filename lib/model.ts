// One call to a language model that must answer in a given JSON shape.
// The same open model runs at two hosts, so one busy host does not stop a person mid-answer.

const HOSTS = [
  { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'GROQ_API_KEY' },
  { url: 'https://api.studio.nebius.com/v1/chat/completions', key: 'NEBIUS_API_KEY' },
] as const;

const MODEL = 'openai/gpt-oss-120b';

export type JsonSchema = Record<string, unknown>;

export const text: JsonSchema = { type: 'string' };
export const yesNo: JsonSchema = { type: 'boolean' };
export const list = (items: JsonSchema): JsonSchema => ({ type: 'array', items });
export const shape = (properties: Record<string, JsonSchema>): JsonSchema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export async function askModel<T>(instructions: string, input: string, schema: JsonSchema): Promise<T> {
  const problems: string[] = [];
  for (const host of HOSTS) {
    const key = process.env[host.key];
    if (!key) {
      problems.push(`${host.key} is not set`);
      continue;
    }
    try {
      const response = await fetch(host.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({
          model: MODEL,
          temperature: 0,
          reasoning_effort: 'low',
          messages: [
            { role: 'system', content: instructions },
            { role: 'user', content: input },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
        }),
      });
      if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 160)}`);
      const body = await response.json();
      return JSON.parse(body.choices[0].message.content) as T;
    } catch (error) {
      problems.push(`${new URL(host.url).host}: ${(error as Error).message}`);
    }
  }
  throw new Error(`No language model answered. ${problems.join('; ')}`);
}
