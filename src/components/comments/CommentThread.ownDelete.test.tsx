import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(__dirname, 'CommentThread.tsx'), 'utf8');

describe('CommentThread own-comment delete', () => {
  it('passes the signed-in viewer to every comment so their own comments offer Delete', () => {
    expect(source.match(/currentUserId=\{viewerId\}/g)?.length).toBe(2);
    expect(source).toContain("viewerId={viewer === 'guest' ? undefined : viewer}");
  });

  it('lets the content owner remove comments when the caller passes the owner', () => {
    expect(source.match(/contentOwnerId=\{contentOwnerId\}/g)?.length).toBe(2);
  });
});
