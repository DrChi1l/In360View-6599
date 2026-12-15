const REVIEW_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;
export const tenantReviewDueAt = (issuedAt = new Date()) => new Date(issuedAt.getTime() + REVIEW_PERIOD_MS);

export function reviewDeadlinePassed(review:{reviewDueAt:Date|null;submittedAt:Date|null}, now=new Date()) {
  return !review.submittedAt && review.reviewDueAt !== null && now.getTime() >= review.reviewDueAt.getTime();
}

export function unsubmittedFeedback(response:{comments:readonly unknown[];photos:readonly unknown[];signatureAssetId?:string|null;approval?:string|null}) {
  return !!(response.comments.length || response.photos.length || response.signatureAssetId || response.approval==="with_observations");
}
