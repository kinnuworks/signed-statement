// Copy the words off a photo of the paper. The worker sees the words before anything is signed and can fix them.
const MODEL = 'nvidia/Nemotron-3.5-Super-VL';

const INSTRUCTIONS =
  'Copy every word on this paper exactly as written. Keep the breaks between paragraphs and between separate fields, but join the lines of one paragraph into one line. Do not correct, summarise, translate or add anything. If a word cannot be read, write [?]. If there is no writing at all, answer NO WRITING.';

export async function readPhoto(photo: File): Promise<string> {
  const data = Buffer.from(await photo.arrayBuffer()).toString('base64');
  const response = await fetch('https://api.studio.nebius.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.NEBIUS_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(50_000),
    body: JSON.stringify({
      model: MODEL,
      temperature: 0,
      max_tokens: 6_000,
      // Copying needs no reasoning, and long reasoning used to eat the whole answer.
      chat_template_kwargs: { enable_thinking: false },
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
  const [answer] = body.choices;
  if (answer.finish_reason !== 'stop') throw new Error(`photo reading stopped: ${answer.finish_reason}`);
  const words = String(answer.message.content ?? '').trim();
  return words === 'NO WRITING' ? '' : words;
}
