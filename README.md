# Fee Manager

Offline-first Progressive Web App (PWA) for coaching center fee management, configured for deployment on GitHub Pages.

## Deploy to GitHub Pages

1. **Create the GitHub repository**
   - Create a new repository on GitHub named `newtons-desk` (if you choose a different name, update `REPO_NAME` at the top of `vite.config.ts` to match).

2. **Upload the code to `main`**
   - Commit and push all project files (including `.github/workflows/deploy.yml` and `package-lock.json`) to the `main` branch, or upload the files directly via the GitHub web UI (`Add file` → `Upload files`).
   - Make sure no `.env` file or private secret is uploaded (`src/firebaseConfig.ts` contains only the public Firebase web config).

3. **Enable GitHub Pages**
   - In your GitHub repository, go to **Settings** → **Pages**.
   - Under **Build and deployment** → **Source**, select **GitHub Actions**.

4. **Find your live URL**
   - Every push to `main` triggers `.github/workflows/deploy.yml`.
   - Once the **Deploy to GitHub Pages** workflow finishes in the **Actions** tab, your site URL appears at the top of **Settings** → **Pages** and under the `deploy` step in **Actions**:
     `https://<USERNAME>.github.io/newtons-desk/`
