# ZAW Dashboard Website

موقع مستقل عن ملفات البوت وجاهز للرفع على Netlify. البوت يبقى على Wispbyte أو أي استضافة بوتات، والموقع يتصل به عن طريق `BOT_API_URL` و `BOT_API_KEY`.

## الملفات

- `public/index.html` واجهة الموقع.
- `public/styles.css` تصميم الموقع.
- `public/app.js` منطق الواجهة.
- `netlify/functions/api.js` الباك اند الخاص بـ Netlify: دخول الأدمن، Discord OAuth، الجلسات، وربط Bot API.
- `netlify.toml` إعدادات Netlify redirects و functions.
- `server.js` للتجربة المحلية فقط خارج Netlify.
- `.env.example` مثال القيم المطلوبة في Netlify.

## رفع الموقع على Netlify

1. ارفع مجلد `ZAW_Dashboard_Website` فقط على GitHub.
2. افتح Netlify.
3. اختر `Add new site` ثم `Import an existing project`.
4. اختر الريبو.
5. Netlify سيقرأ `netlify.toml` تلقائيا.

لو سألك عن الإعدادات، استخدم:

```text
Build command: اتركه فارغ
Publish directory: public
Functions directory: netlify/functions
```

## Environment Variables في Netlify

من Netlify ادخل:

```text
Site configuration -> Environment variables
```

وأضف القيم التالية:

```env
PUBLIC_URL=https://your-site.netlify.app
SESSION_SECRET=change_this_to_a_long_random_secret

ADMIN_PASSWORD=yours67
ADMIN_USER_IDS=1438637247577587783

DISCORD_CLIENT_ID=your_discord_application_client_id
DISCORD_CLIENT_SECRET=your_discord_application_client_secret
DISCORD_REDIRECT_URI=https://your-site.netlify.app/auth/discord/callback

BOT_API_URL=http://93.115.101.151:15964
BOT_API_KEY=put_the_same_BOT_API_KEY_used_in_the_bot_host

BRAND_NAME=ZAW Ultimate
SUPPORT_URL=https://discord.gg/your-server
```

لا تضيف `PORT` على Netlify.

## Discord OAuth

بعد ما Netlify يعطيك رابط الموقع، مثلا:

```text
https://zaw-dashboard.netlify.app
```

ضع في Netlify:

```env
PUBLIC_URL=https://zaw-dashboard.netlify.app
DISCORD_REDIRECT_URI=https://zaw-dashboard.netlify.app/auth/discord/callback
```

ثم افتح Discord Developer Portal:

```text
https://discord.com/developers/applications
```

ادخل على تطبيق البوت، ثم `OAuth2 -> Redirects` وأضف نفس الرابط:

```text
https://zaw-dashboard.netlify.app/auth/discord/callback
```

ثم `Save Changes`.

## BOT_API_URL و Wispbyte

لو Wispbyte أعطاك IP و Port مثل:

```text
http://93.115.101.151:15964
```

استخدم:

```env
BOT_API_URL=http://93.115.101.151:15964
```

لا تضع `/` في آخر الرابط.

`BOT_API_KEY` أنت تختاره بنفسك، ولازم يكون نفس المفتاح في الموقع وفي استضافة البوت.

## التشغيل المحلي

للتجربة خارج Netlify:

```bash
npm start
```

ثم افتح:

```text
http://localhost:3000
```

## الفحص

```bash
node --check server.js
node --check netlify/functions/api.js
node --check public/app.js
```
