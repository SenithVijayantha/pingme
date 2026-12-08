import { toast } from "@/components/ui/toast";
import { getApiErrorMessage } from "./api-error";

/**
 * Show one notification for the operation that owns a failed request.
 * @param error - Original request rejection, including cancellation.
 * @param fallback - Message to use when the API supplies no public explanation.
 */
export function notifyApiError(error: unknown, fallback: string) {
  const title = getApiErrorMessage(error, fallback);
  if (title !== null) toast.add({ type: "error", title });
}
