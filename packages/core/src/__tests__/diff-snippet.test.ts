import { describe, expect, it } from '@jest/globals';
import { extractDiffSnippet } from '../diff/snippet.js';

const SAMPLE = `diff --git a/files/patroni-walg-backup.sh b/files/patroni-walg-backup.sh
index 111..222 100644
--- a/files/patroni-walg-backup.sh
+++ b/files/patroni-walg-backup.sh
@@ -20,8 +20,10 @@
 line20
 line21
 line22
 line23
 line24
-old25
+new25
+extra26
 line27
`;

describe('extractDiffSnippet', () => {
  it('highlights the RIGHT-side target line', () => {
    const snip = extractDiffSnippet(
      SAMPLE,
      'files/patroni-walg-backup.sh',
      25,
      'RIGHT',
      3,
    );
    expect(snip.found).toBe(true);
    const target = snip.lines.find((l) => l.isTarget);
    expect(target?.text).toBe('+new25');
    expect(target?.newLine).toBe(25);
  });

  it('returns found=false for unknown path', () => {
    const snip = extractDiffSnippet(SAMPLE, 'missing.sh', 1, 'RIGHT');
    expect(snip.found).toBe(false);
    expect(snip.lines).toHaveLength(0);
  });
});
