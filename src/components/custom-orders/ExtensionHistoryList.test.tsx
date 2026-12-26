import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { ExtensionHistoryList } from './ExtensionDecisionPanel';
import type { CustomOrderExtensionRequest } from '@/api/CustomOrderApi';

const request = (overrides: Partial<CustomOrderExtensionRequest>) =>
  ({
    id: 'ext_1',
    requestedExtraDays: 1,
    appliedExtraDays: 1,
    reason: 'Fabric arrived late.',
    buyerNote: 'Fine by me.',
    buyerResponseStatus: 'ACCEPTED',
    ...overrides,
  }) as CustomOrderExtensionRequest;

it('speaks to the shopper by default', () => {
  render(<ExtensionHistoryList requests={[request({})]} />);
  expect(screen.getByText('You granted 1 extra day.')).toBeInTheDocument();
  expect(screen.getByText('Your note:')).toBeInTheDocument();
});

it('describes the shopper in the third person for admins', () => {
  render(
    <ExtensionHistoryList
      viewer="admin"
      requests={[
        request({}),
        request({ id: 'ext_2', buyerResponseStatus: 'REJECTED' }),
      ]}
    />,
  );
  expect(screen.getByText('The shopper granted 1 extra day.')).toBeInTheDocument();
  expect(
    screen.getByText('The shopper declined. ARU reviewed the order with the maker.'),
  ).toBeInTheDocument();
  expect(screen.getAllByText("Shopper's note:")).toHaveLength(2);
  expect(screen.queryByText(/^You /)).toBeNull();
  expect(screen.queryByText('Your note:')).toBeNull();
});
