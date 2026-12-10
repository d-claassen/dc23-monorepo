import { wpCli } from './site.mjs';

/**
 * Gives the test site its content, and hands the tests where each page lives.
 */
export default function globalSetup() {
	const output = wpCli( [ 'eval-file', 'wp-content/dc23-suite/seed.php' ] );
	const json = output.split( '\n' ).reverse().find( ( line ) => line.startsWith( '{' ) );
	if ( ! json ) {
		throw new Error( `Seeding the test site printed no pages:\n${ output }` );
	}
	process.env.DC23_SUITE_PAGES = json;
}
