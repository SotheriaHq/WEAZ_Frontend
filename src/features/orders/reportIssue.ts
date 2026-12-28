import { customOrdersBuyerApi, type CustomOrderIssueType } from '@/api/CustomOrderApi';
import { messagingApi } from '@/api/MessagingApi';
import { getPictureUploadMessage } from '@/utils/uploadValidation';

export const MAX_ISSUE_PHOTOS = 5;

/** Problems a shopper can report after delivery. Late orders have their own report. */
export const ISSUE_TYPES: ReadonlyArray<{ value: CustomOrderIssueType; label: string }> = [
  { value: 'MEASUREMENT_NON_COMPLIANCE', label: 'It doesn’t match my measurements' },
  { value: 'MATERIAL_DEFECT', label: 'The material is damaged or faulty' },
  { value: 'UNFINISHED_WORK', label: 'The work isn’t finished' },
  { value: 'WRONG_ITEM', label: 'It’s the wrong item' },
  { value: 'OTHER', label: 'Something else' },
];

export type IssueReport = { issueType: CustomOrderIssueType; description: string; photos: readonly File[] };

export class IssueReportError extends Error {}

const serverMessage = (error: unknown) =>
  String((error as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message ?? '');

/**
 * Uploads the photos, opens the report with them, then puts them in the order
 * conversation, where the maker and ARU can open them.
 */
export async function sendIssueReport(orderId: string, report: IssueReport): Promise<{ photosShared: boolean }> {
  const photoIds: string[] = [];
  try {
    for (const photo of report.photos) {
      photoIds.push((await messagingApi.uploadMessageAttachment(photo)).id);
    }
  } catch (error) {
    throw new IssueReportError(getPictureUploadMessage(error, 'We couldn’t upload your photos, so the report wasn’t sent. Please try again.'));
  }

  try {
    await customOrdersBuyerApi.reportIssue(orderId, {
      issueType: report.issueType,
      description: report.description,
      evidenceJson: { photos: photoIds },
    });
  } catch (error) {
    throw new IssueReportError(/WINDOW_CLOSED/.test(serverMessage(error))
      ? 'The time to report a problem with this order has ended.'
      : 'We couldn’t send your report. Please try again.');
  }

  try {
    await messagingApi.sendCustomOrderMessage(orderId, {
      clientMessageId: crypto.randomUUID(),
      bodyText: 'Photos for the problem I reported.',
      attachmentFileIds: photoIds,
    });
    return { photosShared: true };
  } catch {
    return { photosShared: false };
  }
}
