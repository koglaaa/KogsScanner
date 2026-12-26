# Setting up sync and photos

Three parts, each useful on its own. All of them are free and belong to your own Google account.

| Part | What it does | Time |
|---|---|---|
| A. Live sync (Firebase) | A change on one device appears on the others in about a second | 10 minutes |
| B. Google Sheet and Drive | Backup of all data in a private sheet; photos in private folders of your Drive | 5 minutes, or 3 if the sheet is already in use |
| C. Your devices | Enter the settings once per device | 2 minutes each |

Save a backup file first: More > Backup > Save backup file.

## A. Live sync
1. Open https://console.firebase.google.com and create a project, for example "Morrow". Leave Google Analytics off. Stay on the free plan **Spark**; no credit card is needed. If Firebase offers an upgrade to Blaze, decline.
2. **Realtime Database** (not Firestore) > Create database > location **Belgium (europe-west1)** > start in **locked mode**.
3. Tab **Rules**: replace everything with the text of [firebase/database.rules.json](firebase/database.rules.json) > Publish. After that every signed-in user reaches only their own part.
4. **Authentication** > Get started > **Email/Password** > switch on the first option only > Save.
5. Tab **Users** > Add user: your email and a new, long password that you use nowhere else. This one user is for all your devices.
6. Tab **Settings** > **User actions** > switch **Enable create (sign-up)** off > Save. Then nobody else can make a user in your project. If you do not find the switch, your data is still protected by the rules of step 3.
7. The gear > **Project settings** > General > Your apps > the web symbol `</>` > any name, without Hosting > copy the block `const firebaseConfig = { … }`. It must contain `databaseURL`; if it does not, step 2 was not finished: create the database and copy again.

The configuration is not a secret, the password is. Do not send the password to anyone, Claude included.

What the free plan allows: 100 devices at the same time, 1 GB stored, 10 GB downloaded a month. When a limit is reached, sync pauses and nothing is charged. Current figures: https://firebase.google.com/pricing

## B. Google Sheet and Drive
Is the sheet "KRG Sync" already connected? Then its data and its address stay as they are; do the steps marked *update*.

1. New: make an empty Google Sheet called "KRG Sync". *Update:* open the one you have.
2. Extensions > Apps Script. Replace the text of `Code.gs` with [Code.gs](Code.gs).
3. The gear (Project settings) > tick **Show "appsscript.json" manifest file in editor**. Back in the editor, replace the text of `appsscript.json` with [appsscript.json](appsscript.json) > save.
4. Choose the function `setup` at the top > Run > allow access. Google warns that the app is not verified, because it is your own script: Advanced > Go to project. The script may open this one sheet and the files it made itself, nothing else in your Drive.
5. New: Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. *Update:* Deploy > **Manage deployments** > the pencil > Version: **New version** > Deploy. This keeps the address.
6. Copy the address that ends in `/exec`. The key is in the tab "Key" of the sheet. The address is useless without the key; treat the key like a password.

`setup` makes these private folders in your Drive. Folders for the years are made when the first receipt of that year arrives.

```
Morrow
├── Table
│   ├── Recipes
│   ├── Products
│   ├── Meal History
│   └── Receipts / 2026, 2027 …
└── Backups
```

A folder called "Morrow" that you made by hand is not used, because the script cannot see it. You may move the script's folder, but do not make a second one.

## C. Your devices
**Phone:** More > Sync.
1. Live sync: paste the configuration, enter email and password > Turn on live sync.
2. Google Sheet: address and key > Connect the sheet. Skip this if it is already connected. It also sends your photos to Drive.

**Morrow on the computer** (installed app): Morrow Table > More > Sync.
1. Live sync: the same as on the phone. The app asks once whether it may reach your database; allow it.
2. Photos: address and key > Connect Google Drive.

## Check that it works
1. Both devices show Shopping. Tick an item on the phone: it is ticked on the computer about a second later.
2. Add a photo to a recipe on the phone. It appears in Drive under Morrow / Table / Recipes, and on the computer.
3. Switch the phone to flight mode, tick something, switch it off again. The tick arrives.

## When something is wrong
| Shown | Meaning |
|---|---|
| Offline | No connection. Changes are kept on the device and sent later, in order |
| "Email or password is not right" | Firebase > Authentication > Users shows the user; reset the password there |
| "rules are missing or not published" | Do step A3 again and press Publish |
| Photos wait | The script is still the old version (step B5), or address and key are missing on this device |

To leave: More > Sync > Turn off here. The data stays on the device.
