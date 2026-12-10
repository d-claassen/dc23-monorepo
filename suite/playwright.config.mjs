import { defineConfig } from '@playwright/test';

export default defineConfig( {
	testDir: './tests',
	globalSetup: './tests/global-setup.mjs',
	// PHP messages are matched to the request that caused them, so requests go one at a time.
	fullyParallel: false,
	workers: 1,
	forbidOnly: !! process.env.CI,
	reporter: process.env.CI ? [ [ 'list' ], [ 'github' ] ] : 'list',
	use: {
		baseURL: `http://localhost:${ process.env.WP_ENV_PORT || 8890 }`,
	},
} );
