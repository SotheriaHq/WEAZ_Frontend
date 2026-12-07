import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RunwayStageChrome from '@/components/runway/RunwayStageChrome';


const navigate = vi.fn();
const dispatch = vi.fn();
let unreadCount = 0;

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatch,
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({ notifications: { unreadCount } }),
}));

describe('RunwayStageChrome', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    unreadCount = 0;
  });

  it('shows the unread count on the CLOSED control', () => {
    unreadCount = 3;
    render(<RunwayStageChrome />);

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Open menu, 3 unread notifications'),
    ).toBeInTheDocument();
  });

  it('shows no badge at all when nothing is unread', () => {
    render(<RunwayStageChrome />);
    expect(screen.getByLabelText('Open menu')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('caps the badge rather than letting it widen the pill', () => {
    unreadCount = 250;
    render(<RunwayStageChrome />);
    expect(screen.getByText('99+')).toBeInTheDocument();
  });

  it('carries the drawn wordmark, and only once', () => {
    render(<RunwayStageChrome />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    const marks = screen.getAllByRole('img');
    expect(marks).toHaveLength(1);
    expect(marks[0]).toHaveAccessibleName('ARU');
    expect(marks[0].getAttribute('src')).toMatch(/(?:aru|wiez)-wordmark/);
  });

  it('does not repeat the active destination', () => {
    render(<RunwayStageChrome />);
    expect(screen.queryByText(/runway/i)).not.toBeInTheDocument();
  });

  it('opens the menu and reaches search', () => {
    render(<RunwayStageChrome />);

    fireEvent.click(screen.getByLabelText('Open menu'));
    expect(dispatch).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Search'));
    expect(navigate).toHaveBeenCalledWith('/search');
  });
});
