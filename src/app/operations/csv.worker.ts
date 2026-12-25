/// <reference lib="webworker" />
import { compareCsv, ComparisonInput, parseCsv } from './csv-engine';
import { ParsedCsv } from './operation.model';
let parsed: ParsedCsv | null = null;
addEventListener('message', async ({ data }: MessageEvent<{ type: 'parse'; file: File; delimiter: string; encoding: string } | { type: 'compare'; input: ComparisonInput }>) => {
  try {
    if (data.type === 'parse') {
      parsed = null;
      const bytes = await data.file.arrayBuffer();
      const text = new TextDecoder(data.encoding, { fatal: true }).decode(bytes);
      parsed = parseCsv(text, data.delimiter, processed => postMessage({ type: 'progress', phase: 'parse', processed, total: text.length }));
      postMessage({ type: 'parsed', headers: parsed.headers, sample: parsed.rows.slice(0, 5), total: parsed.rows.length });
    } else {
      if (!parsed) throw new Error('Selecciona y lee un archivo antes de comparar.');
      const results = compareCsv(parsed.rows, data.input, processed => postMessage({ type: 'progress', phase: 'compare', processed, total: parsed!.rows.length }));
      postMessage({ type: 'compared', results });
    }
  } catch (error) { postMessage({ type: 'error', message: error instanceof Error ? error.message : 'No se pudo procesar el CSV.' }); }
});
