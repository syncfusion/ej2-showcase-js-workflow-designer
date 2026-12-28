# ej2-js-workflow-designer

JavaScript showcase for the Essential JS 2 Workflow Designer. It is a port of the React showcase (`ej2-react-workflow-designer`): a template gallery, a Studio with the designer, and a run Monitor, built with plain JavaScript modules and webpack.

## Scripts

- `npm install`: install dependencies (the `@syncfusion` registry is set in `.npmrc`).
- `npm start`: webpack dev server.
- `npm run build`: production build into `dist/`.
- `npm test`: unit tests (`node --test` with jsdom).
- `npm run ci-publish`: gulp `publish-sample`, used by the Jenkinsfile.

## Configuration

Set these environment variables when building to point at other services:

- `BACKEND_BASE_URL`: the sample REST and SignalR backend.
- `AI_ASSIST_URL`: the AI Assist server.

## Layout

- `src/index.js`, `src/router.js`: app shell and hash routes (`/`, `/build/:templateId`, `/monitor`, `/monitor/:runId`).
- `src/components/`: header, gallery, hero, studio, monitor and shared controls.
- `src/services/`: store, recorder, webhook, backend, AI overlay and other services.
- `src/templates/`: the support, inventory and incident templates.
- 
