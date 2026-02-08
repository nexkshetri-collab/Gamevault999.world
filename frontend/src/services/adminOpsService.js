/**
 * Admin Operations Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/requests/{id}/approve (not deposits/{id}/confirm or withdrawals/{id}/approve)
 * - /api/admin/requests/{id}/reject
 * - /api/admin/ops/withdrawals/{id}/complete
 * - /api/admin/ops/jobs
 * - /api/admin/ops/jobs/{job_name}
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems } from './api';

export const adminOpsService = {
  // CANONICAL: /api/admin/requests/{id}/approve (for all deposits/withdrawals)
  confirmDeposit: (depositId, data) => safeApiCall(() => 
    api.post(`/admin/requests/${depositId}/approve`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/reject
  // Backend expects reason as query param, not body
  failDeposit: (depositId, data) => safeApiCall(() => 
    api.post(`/admin/requests/${depositId}/reject`, null, {
      params: { reason: data?.reason || 'admin_reject' },
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/approve
  approveWithdrawal: (withdrawalId, data) => safeApiCall(() => 
    api.post(`/admin/requests/${withdrawalId}/approve`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/reject
  // Backend expects reason as query param, not body
  rejectWithdrawal: (withdrawalId, data) => safeApiCall(() => 
    api.post(`/admin/requests/${withdrawalId}/reject`, null, {
      params: { reason: data?.reason || 'admin_reject' },
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/ops/withdrawals/{id}/complete
  completeWithdrawal: (withdrawalId, data) => safeApiCall(() => 
    api.post(`/admin/ops/withdrawals/${withdrawalId}/complete`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/approve
  approvePaymentRequest: (requestId, data) => safeApiCall(() => 
    api.post(`/admin/requests/${requestId}/approve`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/reject
  // Backend expects reason as query param, not body
  rejectPaymentRequest: (requestId, data) => safeApiCall(() => 
    api.post(`/admin/requests/${requestId}/reject`, null, {
      params: { reason: data?.reason || 'admin_reject' },
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/resend-telegram
  resendPaymentRequest: (requestId) => safeApiCall(() => 
    api.post(`/admin/requests/${requestId}/resend-telegram`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/ops/jobs/settlement
  triggerSettlementJob: () => safeApiCall(() => 
    api.post('/admin/ops/jobs/settlement', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/ops/jobs/recompute
  triggerRecomputeJob: () => safeApiCall(() => 
    api.post('/admin/ops/jobs/recompute', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Generic job trigger
  triggerJob: (jobName) => safeApiCall(() => 
    api.post(`/admin/ops/jobs/${jobName}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/ops/jobs
  getAvailableJobs: async () => {
    const res = await safeApiCall(() => api.get('/admin/ops/jobs'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'jobs');
    }
    return res;
  },
  
  // Get job status (Tier-7, may not be available)
  getJobStatus: (jobId) => safeApiCall(() => api.get(`/admin/jobs/${jobId}/status`)),
};

export default adminOpsService;
