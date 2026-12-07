
function normalizePath(filename) {
  return String(filename || '').replace(/\\/g, '/');
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow raw <img> and <video> elements; use MediaRenderer instead.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          allowFiles: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      noRawImg: 'Raw <img> is forbidden. Use MediaRenderer (global media invariant).',
      noRawVideo: 'Raw <video> is forbidden. Use MediaRenderer (global media invariant).',
    },
  },

  create(context) {
    const filename = normalizePath(context.getFilename());
    const options = context.options?.[0] || {};
    const allowFiles = new Set(
      (options.allowFiles || []).map((p) => normalizePath(p))
    );

    if (filename.endsWith('/src/components/media/MediaRenderer.tsx')) {
      return {};
    }

    for (const allowed of allowFiles) {
      if (allowed && filename.endsWith(allowed)) {
        return {};
      }
    }

    return {
      JSXOpeningElement(node) {
        const name = node.name;
        if (!name) return;

        if (name.type !== 'JSXIdentifier') return;

        if (name.name === 'img') {
          context.report({ node, messageId: 'noRawImg' });
        }
        if (name.name === 'video') {
          context.report({ node, messageId: 'noRawVideo' });
        }
      },
    };
  },
};
