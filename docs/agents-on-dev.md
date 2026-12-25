# Coding agents on dev

How a coding agent tries a pull request on the [dev sites](shared-dev.md), signed in as a made-up member.
Agents may do this without asking. Staging holds real people, so they never test there.

- Agents: [deploy](#deploy) and [sign in](#sign-in)
- Maintainers: [give an agent access](#give-an-agent-access), once per person

## Deploy

1. **See what is there.** The site's version is at `/api/health`:

   ```bash
   curl -fsS https://dev-utantill.chalmerssangkor.se/api/health
   ```

   Here are the [addresses](https://github.com/chalmers-choir/csk-infra/blob/main/docs/architecture.md#environments).
   A version that starts with `dev-` is not a release. The 40 characters after it are the commit, which
   leads to its pull request:

   ```bash
   gh api repos/chalmers-choir/utantill/commits/<commit>/pulls --jq '.[] | [.number, .state, .title] | @tsv'
   ```

2. **If that is another open pull request, ask the person you work for before you replace it.** Someone
   may be testing it. A release, a closed pull request or your own can be replaced. So can a build of
   `main`.
3. **Start the workflow** *Deploy to shared dev* with the pull request's number. `ref` is the default
   branch, which is `master` in csk-hub:

   ```bash
   gh api -X POST repos/chalmers-choir/utantill/actions/workflows/dev.yml/dispatches \
     -f ref=main -f 'inputs[pr]=<pull request>'
   ```

   Don't comment `/deploy`. That is for people, and an agent's GitHub connection may change commands in
   comments so that nothing starts. The [same limits](shared-dev.md#a-pull-request) apply here.
4. **Wait for the run.** It takes a few minutes, and turns green when the site runs the pull request:

   ```bash
   gh api 'repos/chalmers-choir/utantill/actions/workflows/dev.yml/runs?event=workflow_dispatch&per_page=3' \
     --jq '.workflow_runs[] | [.display_title, .status, .conclusion, .html_url] | @tsv'
   ```

5. **Check the version** at `/api/health` before you test, and again when you are done. If it changed in
   between, someone else deployed and your result doesn't count.

Say in your reply what you left on dev. Starting a site over deletes its data, so ask before you do that.

## Sign in

Every app signs in through Hub on dev. Choose the
[demo account](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md#accounts) with the least
access that shows what you test. They share one password, in the environment variable
`DEV_DEMO_PASSWORD`. If it is empty, test what you can without signing in, and ask the person you work for
to [add it](#give-an-agent-access). Never ask for the password in a chat.

With Playwright:

```js
await page.goto("https://dev-portal.chalmerssangkor.se/login");
await page.locator('input[name="identifier"]').fill("medlem@example.com");
await page.locator('input[name="password"]').fill(process.env.DEV_DEMO_PASSWORD);
await page.locator('button[type="submit"]').click();
await page.waitForURL((url) => url.pathname !== "/login");
```

The browser is then signed in to Hub, and the other apps' sign-in buttons don't ask for the password.

- Never print the password, or put it in a file, screenshot, issue or pull request.
- Don't change a demo account's password, email or two-factor sign-in. Others use the same account.
- Enter only made-up data. The sites are public.

## Give an agent access

You need [access to the secrets](https://github.com/chalmers-choir/csk-infra/blob/main/docs/getting-started.md)
in csk-infra, and a computer.

1. **Get the password.** In an updated `main` of csk-infra:

   ```bash
   set -a && source .env && set +a
   scripts/csk secrets decrypt dev csk-hub
   ```

   It writes `.secrets/csk-hub-dev.env`, or says nothing if the file is up to date.
2. **Copy it** without showing it, on a Mac:

   ```bash
   sed -n 's/^DEMO_PASSWORD=//p' .secrets/csk-hub-dev.env | tr -d '\n' | pbcopy
   ```

   On another computer, open the file and copy the value after `DEMO_PASSWORD=`.
3. **Save it where the agent runs**, never in a chat:

   - **Claude in the cloud:** open your
     [cloud environment](https://code.claude.com/docs/en/cloud-environments#configure-your-environment)
     and add the line `DEV_DEMO_PASSWORD=<the password>` under **Environment variables**. Under **Network
     access**, allow the addresses of the dev sites and `dev-s3.chalmerssangkor.se`. Save.
   - **An agent on your computer:** set `DEV_DEMO_PASSWORD` in the terminal you start it from.

4. **Check it** in a new session. Ask the agent to sign in to Hub on dev as `medlem@example.com`. Sessions
   that were already open may not have the password yet.

Everyone who uses that cloud environment, and every agent in it, can read the password. That is fine for
this one, because it only opens made-up data on dev. Don't save other passwords this way.

**To change the password**, [change `DEMO_PASSWORD`](https://github.com/chalmers-choir/csk-infra/blob/main/docs/environment.md#change-a-value)
for Hub in dev, [start Hub over](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md#demo-data),
and save the new one as above. The accounts keep the old password until Hub starts over.
