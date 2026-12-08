import axios from "axios";

const unexpected = "Something went wrong. Please try again.";

/**
 * Select the message for a failed API operation. Only expected application
 * failures carry public messages: some server-side 500 responses include raw
 * exception text. Transport errors have no usable response body.
 * @param error - The original rejection from the request.
 * @param fallback - Operation-specific copy for an unusable API response.
 * @returns Plain notification text, or null when the caller cancelled the request.
 */
export function getApiErrorMessage(
  error: unknown,
  fallback = unexpected,
): string | null {
  if (axios.isCancel(error)) return null;
  if (!axios.isAxiosError<unknown>(error)) return unexpected;
  if (error.code === "ERR_CANCELED") return null;

  const { response } = error;
  if (response) {
    if (response.status >= 500)
      return "Something went wrong on our end. Please try again later.";

    const body = response.data;
    if (
      response.status >= 200 &&
      response.status < 500 &&
      body &&
      typeof body === "object" &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      const message = body.message.trim();
      if (
        message &&
        !/[\r\n]|<[^>]+>|^(?:\w*Error:|Request failed with status code )/i.test(
          message,
        )
      ) {
        return message;
      }
    }
    
    return fallback;
  }

  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
    return "The request took too long. Please try again.";
  }
  if (error.code === "ERR_NETWORK" || error.request) {
    return "Unable to connect to the server. Please check your internet connection and try again.";
  }
  return fallback;
}
