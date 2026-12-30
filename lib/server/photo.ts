// Copy the words off a photo of the paper. The worker sees the result next to the photo and can fix it.
const MODEL = 'nvidia/Nemotron-3.5-Super-VL';

const INSTRUCTIONS =
  'Copy every word on this paper exactly as written, keeping the line breaks between paragraphs. Do not correct, summarise, translate or add anything. If a word cannot be read, write [?]. If there is no writing, answer with nothing.';

export async function readPhoto(photo: File): Promise<string> {
  const data = Buffer.from(await photo.arrayBuffer()).toString('base64');
  const response = await fetch('https://api.studio.nebius.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.NEBIUS_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(50_000),
    body: JSON.stringify({
      model: MODEL,
      temperature: 0,
      max_tokens: 3_000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: INSTRUCTIONS },
            { type: 'image_url', image_url: { url: `data:${photo.type};base64,${data}` } },
          ],
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`photo reading ${response.status}`);
  const body = await response.json();
  return String(body.choices[0].message.content ?? '').trim();
}
