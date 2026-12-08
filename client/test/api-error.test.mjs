import assert from "node:assert/strict";
import test from "node:test";
import { AxiosError, CanceledError } from "axios";
import { getApiErrorMessage } from "../src/lib/api-error.ts";

const fallback = "Unable to update your profile.";

function failure(status, data) {
  return new AxiosError("Request failed with status code " + status, undefined, undefined, {}, { status, data });
}

test("expected failures use the API's public message", () => {
  for (const [status, message] of [
    [400, "Invalid password"], [400, "Account already exists"],
    [413, "Images must be 3 MiB or smaller."], [401, "Please sign in again"],
    [429, "Too many attempts. Try again later."], [200, "Missing details"],
  ]) {
    assert.equal(getApiErrorMessage(failure(status, { message: " " + message + " " }), fallback), message);
  }
});

test("malformed and diagnostic responses use safe fallback copy", () => {
  for (const body of [undefined, null, "Bad Request", {}, { message: {} }, { message: " " },
    { message: "<html>Bad Gateway</html>" }, { message: "TypeError: bad value\n at server.js:3" }]) {
    assert.equal(getApiErrorMessage(failure(400, body), fallback), fallback);
  }
  assert.equal(getApiErrorMessage(failure(500, { message: "private database details" }), fallback),
    "Something went wrong on our end. Please try again later.");
  assert.equal(getApiErrorMessage(new Error("private details"), fallback), "Something went wrong. Please try again.");
});

test("network errors, timeouts and cancellations have distinct outcomes", () => {
  assert.equal(getApiErrorMessage(new AxiosError("Network Error", "ERR_NETWORK")),
    "Unable to connect to the server. Please check your internet connection and try again.");
  for (const code of ["ECONNABORTED", "ETIMEDOUT"]) {
    assert.equal(getApiErrorMessage(new AxiosError("timeout", code)), "The request took too long. Please try again.");
  }
  assert.equal(getApiErrorMessage(new CanceledError()), null);
  assert.equal(getApiErrorMessage(new AxiosError("aborted", "ERR_CANCELED")), null);
});
