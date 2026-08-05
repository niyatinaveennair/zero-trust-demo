# Zero Trust Login Experience with Auth0

A web application demonstrating modern **Identity and Access Management (IAM)**
and Zero Trust authentication — delegated login through **Auth0 Universal
Login** over **OpenID Connect**, with route-level authorization on the server.

![Node.js](https://img.shields.io/badge/Node.js-22.x%20LTS-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![Auth0](https://img.shields.io/badge/Auth0-Identity%20Provider-EB5424?logo=auth0&logoColor=white)
![OIDC](https://img.shields.io/badge/OpenID%20Connect-OAuth%202.0-F78C40?logo=openid&logoColor=white)

This repo has two halves, and the second one is the point:

1. **A working implementation** of delegated authentication (below).
2. **[`DEVICE_TRUST_PRD.md`](DEVICE_TRUST_PRD.md)** — a product requirements
   document for the feature this demo is missing: device posture as an access
   signal, so that trusted devices skip MFA and unknown devices don't.

---

## The idea

"Zero Trust" is often reduced to *"add MFA."* The actual principle from
[NIST SP 800-207](https://csrc.nist.gov/publications/detail/sp/800-207/final) is
narrower and more demanding: **never trust, always verify** — no request is
trusted because of where it came from, and access decisions get re-evaluated
against current signals rather than assumed from a past login.

This implementation covers the identity half of that: the application never sees
a password, authentication happens against a dedicated identity provider, and
protected routes verify session state on every request.

The half it *doesn't* cover — device health as a second signal — is specified in
the PRD instead of hand-waved. That gap is deliberate and documented.

## Architecture

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as Express app
    participant Z as Auth0 (IdP)

    U->>A: GET / (unauthenticated)
    A-->>U: Public page + login link

    U->>A: GET /login
    A->>Z: Redirect - Authorization Code Flow
    Z-->>U: Universal Login (credentials never touch the app)
    U->>Z: Authenticates (+ MFA if configured)
    Z->>A: Redirect back with authorization code
    A->>Z: Exchange code for ID token (server-side, uses CLIENT_SECRET)
    Z-->>A: ID token + user claims
    A-->>U: Session cookie set

    U->>A: GET /profile
    A->>A: requiresAuth() checks session
    alt authenticated
        A-->>U: Profile from req.oidc.user
    else not authenticated
        A-->>U: Redirect to /login
    end
```

**Why Authorization Code Flow matters here:** the code-for-token exchange happens
server-to-server using `CLIENT_SECRET`, so the token never passes through the
browser's address bar or history. The alternative Implicit Flow returns tokens
directly in the URL fragment and is no longer recommended for new applications.

## Implementation

`server.js` is intentionally small — the security properties come from
delegating to `express-openid-connect` correctly rather than from custom code:

```js
const config = {
  authRequired: false,              // public by default; protect routes explicitly
  auth0Logout: true,                // log out of the IdP, not just the local session
  secret: process.env.SECRET,       // signs the session cookie
  baseURL: process.env.BASE_URL,
  clientID: process.env.CLIENT_ID,
  issuerBaseURL: process.env.ISSUER_BASE_URL,
};
app.use(auth(config));
```

Two choices worth naming:

- **`authRequired: false`** makes routes public by default and requires
  protection to be added deliberately per route. The opposite default would be
  safer in a real product; here it exists so the demo can show a public page and
  a protected page side by side.
- **`auth0Logout: true`** terminates the *Auth0* session, not just the local
  cookie. Without it, "logout" clears the app session while the IdP silently logs
  the user straight back in — a genuinely confusing bug the first time you hit it.

| Route | Protection | Behavior |
|---|---|---|
| `GET /` | none | Renders login or logout state from `req.oidc.isAuthenticated()` |
| `GET /profile` | `requiresAuth()` | Shows name and email from the ID token; redirects to login otherwise |
| `GET /login` · `GET /logout` | provided by middleware | Handled by `express-openid-connect` |

## What's missing, and the PRD that specifies it

Credentials plus MFA on every login treats a managed corporate laptop and an
unknown personal device identically — maximum friction for the safe case, and no
extra scrutiny for the risky one.

**[`DEVICE_TRUST_PRD.md`](DEVICE_TRUST_PRD.md)** specifies the fix as a product
document rather than code: device posture checks (OS version, disk encryption,
firewall, MDM enrollment, endpoint agent), separate user flows for trusted and
untrusted devices, and an explicit argument that **device trust is not binary** —
it should be continuously re-evaluated, combined with user risk score, session
age, location, and resource sensitivity, and allowed to decay when posture data
goes stale.

It includes measurable success criteria (80% fewer MFA challenges on trusted
devices within 60 days; no increase in compromise incidents; 90% enrollment in
30 days) and a tradeoffs section covering BYOD privacy, graceful fallback rather
than hard blocking, and the over-trust risk that a device trusted at enrollment
can be compromised later.

## Running it locally

**Prerequisites:** Node.js 18+ and a free [Auth0](https://auth0.com/) account.

```bash
git clone https://github.com/niyatinaveennair/zero-trust-demo.git
cd zero-trust-demo
npm install
cp .env.example .env      # then fill in from your Auth0 dashboard
npm start
```

Visit [http://localhost:3000](http://localhost:3000).

**Auth0 setup:** create a *Regular Web Application*, then set
**Allowed Callback URLs** to `http://localhost:3000/callback` and both
**Allowed Logout URLs** and **Allowed Web Origins** to `http://localhost:3000`.
A mismatch between these and `BASE_URL` is the cause of most first-run failures.

Generate the session secret with:

```bash
openssl rand -hex 32
```

## Security notes

- **`.env` is gitignored** and `.env.example` ships placeholders only. No real
  credentials have ever been committed to this repository.
- **`node_modules/` is gitignored.** An earlier version of this repo committed
  it; the history was rebuilt to remove it.
- **The application never handles passwords.** Credentials are entered on Auth0's
  domain, so the app's threat surface excludes credential storage entirely.
- **`CLIENT_SECRET` is server-side only** and is never sent to the browser.

## Limitations

- **No device posture checks** — that's the subject of the PRD, not the code.
- **No role-based access control.** Every authenticated user sees the same
  routes; there are no scopes, permissions, or claim-based authorization.
- **No token refresh handling.** Sessions rely on the middleware's defaults with
  no explicit expiry or renewal strategy.
- **Inline HTML in route handlers.** Fine at this size, wrong past about three
  routes; a template engine would be the next step.
- **Runs over HTTP locally.** Any real deployment requires HTTPS, since session
  cookies over plaintext defeat the point.

## Tech stack

**Node.js** · **Express** · **Auth0** · **OpenID Connect / OAuth 2.0** ·
`express-openid-connect` · `dotenv`
