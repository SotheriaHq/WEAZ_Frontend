import React from 'react';

interface VisitorDesignsEmptyProps {
  query: string;
  onClear: () => void;
}

/**
 * Empty state for a visitor's view of a brand's public designs. A search
 * that matches nothing must not read as if the brand had no designs.
 */
const VisitorDesignsEmpty: React.FC<VisitorDesignsEmptyProps> = ({ query, onClear }) => {
  const trimmed = query.trim();
  if (!trimmed) {
    return <div className="text-center text-gray-500">No designs available.</div>;
  }
  return (
    <div className="text-center text-gray-500" role="status">
      <p>No designs match &ldquo;{trimmed}&rdquo;.</p>
      <button
        type="button"
        onClick={onClear}
        className="mt-2 text-sm font-semibold text-purple-600 underline-offset-2 hover:underline dark:text-purple-300"
      >
        Clear search
      </button>
    </div>
  );
};

export default VisitorDesignsEmpty;
