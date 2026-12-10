import { test, expect } from '@playwright/test';
import {
	configuredPlugins,
	duplicateNodes,
	logPosition,
	mainEntityTypes,
	pages,
	phpProblemsSince,
	structuredData,
	unresolvedReferences,
	wpCli,
} from './site.mjs';

/**
 * What each kind of page should show for the plugins acting on it: what the page is about,
 * and text the plugins' blocks put on it.
 */
const EXPECTED = {
	'front page': {},
	'blog index': {},
	article: { about: 'BlogPosting', text: [ 'Estimated reading time' ] },
	'category archive': { about: 'Blog' },
	'author archive': {},
	'portfolio page': { about: 'Person', text: [ 'linkedin.com/in/pat-example' ] },
	download: { about: 'Product', text: [ 'Developer application', 'Linux' ] },
	'download with variations': { about: 'Product' },
	checkout: {},
	event: { about: 'Event', text: [ 'The Event Venue', '123 Fake Street', 'hosters.example.com', 'conference.example.com' ] },
	'event archive': {},
};

test( 'all plugins are active together without PHP problems', async ( { request } ) => {
	const active = wpCli( [ 'plugin', 'list', '--status=active', '--field=name' ] ).split( '\n' ).map( ( line ) => line.trim() );

	for ( const plugin of configuredPlugins() ) {
		expect( active, `${ plugin } is active` ).toContain( plugin );
	}
	expect( await phpProblemsSince( request, 0 ) ).toEqual( [] );
} );

test( 'the dashboard works with all plugins active', async ( { request } ) => {
	const position = await logPosition( request );

	await request.get( '/wp-login.php' );
	const login = await request.post( '/wp-login.php', {
		form: { log: 'admin', pwd: 'password', 'wp-submit': 'Log In', testcookie: '1' },
	} );
	expect( login.ok() ).toBe( true );

	for ( const screen of [ '/wp-admin/', '/wp-admin/edit.php', '/wp-admin/edit.php?post_type=page', '/wp-admin/edit.php?post_type=download', '/wp-admin/edit.php?post_type=tribe_events', '/wp-admin/admin.php?page=wpseo_dashboard' ] ) {
		const response = await request.get( screen );
		expect( response.status(), screen ).toBe( 200 );
		expect( await response.text(), `${ screen } is the dashboard, not the login form` ).toContain( 'wpadminbar' );
	}
	expect( await phpProblemsSince( request, position ) ).toEqual( [] );
} );

for ( const [ name, expected ] of Object.entries( EXPECTED ) ) {
	test( `the ${ name } shows consistent structured data`, async ( { request, baseURL } ) => {
		const url = pages()[ name ];
		expect( url, `the site has a ${ name }` ).toBeTruthy();
		const position = await logPosition( request );

		const response = await request.get( url );
		expect( response.status() ).toBe( 200 );
		const html = await response.text();

		const documents = structuredData( html );
		expect( documents.filter( ( document ) => '@graph' in document ), 'one schema graph' ).toHaveLength( 1 );
		expect( duplicateNodes( documents ), 'nothing described twice in the graph' ).toEqual( [] );
		expect( unresolvedReferences( documents, url, `${ baseURL }/` ), 'references that lead nowhere' ).toEqual( [] );
		if ( expected.about ) {
			expect( mainEntityTypes( documents, url ), 'what the page is about' ).toContain( expected.about );
		}
		for ( const text of expected.text ?? [] ) {
			expect( html, 'output of the plugins\' blocks' ).toContain( text );
		}

		expect( await phpProblemsSince( request, position ) ).toEqual( [] );
	} );
}
