import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { setStoredToken } from "../../lib/auth.js";

process.env.NEXT_PUBLIC_API_URL = "http://api.test";

const { listAdminFeedback, submitFeedback, updateAdminFeedbackStatus } = await import(
  "./apiHandler.js"
);

const originalFetch = globalThis.fetch;

function ensureStorage() {
  if (globalThis.window?.localStorage) return;
  const store = new Map();
  const localStorage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
  globalThis.localStorage = localStorage;
  globalThis.window = {
    localStorage,
    location: { pathname: "/feedback", replace() {} },
  };
}

after(() => {
  globalThis.fetch = originalFetch;
});

describe("feedback API", () => {
  it("posts only the ratings and note for the signed-in user", async () => {
    ensureStorage();
    setStoredToken("user-token");
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), "http://api.test/api/feedback");
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Authorization, "Bearer user-token");
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.deepEqual(JSON.parse(options.body), {
        overall_rating: 5,
        likely_to_use: 4,
        likely_to_share: 3,
        comments: "A softer green",
      });
      return new Response(
        JSON.stringify({
          feedback: {
            id: 11,
            company_name: "Soap Co",
            user_name: "Ada",
            overall_rating: 5,
            status: "new",
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    };

    const data = await submitFeedback({
      overall_rating: 5,
      likely_to_use: 4,
      likely_to_share: 3,
      comments: "  A softer green  ",
      company_name: "Should not be sent",
      user_name: "Should not be sent",
      user_email: "nope@example.com",
      created_at: "2020-01-01",
    });
    assert.equal(data.feedback.id, 11);
    assert.equal(data.feedback.company_name, "Soap Co");
  });

  it("does not call the server when the form is invalid", async () => {
    ensureStorage();
    setStoredToken("user-token");
    let called = false;
    globalThis.fetch = async () => {
      called = true;
      return new Response("{}", { status: 201 });
    };
    await assert.rejects(
      submitFeedback({ overall_rating: 9, likely_to_use: 1, likely_to_share: 1, comments: "x" }),
      (error) => {
        assert.equal(error.status, 400);
        assert.match(error.message, /1 to 5/);
        return true;
      }
    );
    await assert.rejects(
      submitFeedback({
        overall_rating: 5,
        likely_to_use: 5,
        likely_to_share: 5,
        comments: "a".repeat(5001),
      }),
      (error) => {
        assert.equal(error.status, 400);
        assert.match(error.message, /5,000/);
        return true;
      }
    );
    assert.equal(called, false);
  });

  it("keeps a 400 and a rate limit on the error", async () => {
    ensureStorage();
    setStoredToken("user-token");
    const bodies = [
      { status: 400, json: { error: "Rating is required" } },
      { status: 429, json: { error: "Too many feedback notes" } },
    ];
    globalThis.fetch = async () => {
      const next = bodies.shift();
      return new Response(JSON.stringify(next.json), {
        status: next.status,
        headers: { "Content-Type": "application/json" },
      });
    };
    const input = { overall_rating: 2, likely_to_use: 2, likely_to_share: 2 };
    await assert.rejects(submitFeedback(input), (error) => {
      assert.equal(error.status, 400);
      assert.equal(error.message, "Rating is required");
      return true;
    });
    await assert.rejects(submitFeedback(input), (error) => {
      assert.equal(error.status, 429);
      assert.match(error.message, /Too many/);
      return true;
    });
  });

  it("loads the admin list with a status filter and a bearer token", async () => {
    ensureStorage();
    setStoredToken("admin-token");
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), "http://api.test/api/admin/feedback?status=reviewed");
      assert.equal(options.headers.Authorization, "Bearer admin-token");
      assert.equal(options.method, undefined);
      return new Response(
        JSON.stringify({
          feedback: [{ id: 3, status: "reviewed" }],
          counts: { new: 1, reviewed: 2, archived: 4 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const data = await listAdminFeedback({ status: "reviewed" });
    assert.equal(data.feedback[0].status, "reviewed");
    assert.equal(data.counts.archived, 4);
  });

  it("patches a status and reports a missing note", async () => {
    ensureStorage();
    setStoredToken("admin-token");
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      if (calls.length === 1) {
        return new Response(JSON.stringify({ feedback: { id: "abc-1", status: "archived" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: "Feedback not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    };

    const saved = await updateAdminFeedbackStatus("abc-1", "archived");
    assert.equal(saved.feedback.status, "archived");
    assert.equal(calls[0].options.method, "PATCH");
    assert.deepEqual(JSON.parse(calls[0].options.body), { status: "archived" });
    assert.equal(calls[0].url, "http://api.test/api/admin/feedback/abc-1");
    assert.equal(calls[0].options.headers.Authorization, "Bearer admin-token");

    await assert.rejects(updateAdminFeedbackStatus(44, "new"), (error) => {
      assert.equal(error.status, 404);
      assert.match(error.message, /not found/);
      return true;
    });

    let extra = false;
    globalThis.fetch = async () => {
      extra = true;
      return new Response("{}", { status: 200 });
    };
    await assert.rejects(updateAdminFeedbackStatus(44, "published"), (error) => {
      assert.equal(error.status, 400);
      return true;
    });
    assert.equal(extra, false);
  });
});
