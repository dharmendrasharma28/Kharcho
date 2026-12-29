# Switch on Google backup

The feature is built in but off, because Google requires the app's owner to register it once. It is free. Only you do this.
Anyone using the app then just enters their Gmail address.

Before you start, publish the app and note its address (see [README.md](README.md)).

## 1. Create a project

Open <https://console.cloud.google.com/projectcreate>, enter a name such as `Expense Tracker` and select **Create**.

## 2. Switch on Google Drive

Open <https://console.cloud.google.com/apis/library/drive.googleapis.com>, check that your project is selected at the top and
select **Enable**.

## 3. Describe the app

Open <https://console.cloud.google.com/auth/overview> and select **Get started**. Enter the app name and your email, choose
**External** as the audience and finish.

Then choose who can sign in, under **Audience**:

- **Only you or family:** leave it in *Testing* and add each Gmail address under **Test users**. Google shows a warning screen
  the first time, which is normal.
- **Anyone:** select **Publish app**. The app asks for one permission, `drive.appdata`, which Google lists as non-sensitive.

## 4. Get the client ID

Open <https://console.cloud.google.com/auth/clients>, select **Create client** and choose **Web application**. Under
**Authorized JavaScript origins** add:

- your app's address, only up to the domain. For `https://yourname.github.io/Kharcho/` enter `https://yourname.github.io`
- `http://localhost` and `http://localhost:4173`, to try it on your computer

Leave **Authorized redirect URIs** empty. Select **Create** and copy the **Client ID**, which ends in
`.apps.googleusercontent.com`. You do not need the client secret. Do not put it in the code.

## 5. Add it to the app

In `src/config/google.ts`, paste it between the quotes:

```ts
export const GOOGLE_CLIENT_ID = 'paste-it-here.apps.googleusercontent.com'
```

Build and publish as usual. A client ID is public by design, so committing it is safe.

## Check that it works

1. Open the app, enter your Gmail address and continue with Google.
2. Add an expense and wait a few seconds. *Settings → Google backup* should say "Everything is backed up".
3. Open the app in another browser, enter the same Gmail address, and your expenses should appear.
4. Do the same on an iPhone from the home screen app. Google's sign-in window can behave differently there.

## How it behaves

- **First open:** if the device is empty, the newest backup for that Gmail address is restored straight away.
- **Device already has expenses:** the app asks whether to add the backup or replace what is there.
- **Automatic backup** runs a few seconds after each change while Google stays signed in, which is about an hour. After that,
  the home screen shows a *Back up* button. Renewing it silently would need a server.
- **Where backups are:** a hidden folder in the person's own Google Drive that only this app can open. The app cannot see their
  other files.
- **Deleting backups:** in the app, *Settings → Google backup → Delete Google backups*. This also disconnects Google, so
  nothing is uploaded again. *Start fresh* can delete the backups and the expenses on the phone together.

## If something goes wrong

| Message | What to do |
| --- | --- |
| `origin_mismatch` or `invalid_client` in Google's window | Check step 4: the origin must match exactly and the client ID must be complete. Changes can take a few minutes. |
| "Access blocked" | Add the Gmail address as a test user, or publish the app (step 3). |
| "Google Drive is not switched on for this app yet" | Do step 2. |
| "The Google window was blocked" | Allow pop-ups for the app's address. |
