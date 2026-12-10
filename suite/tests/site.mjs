/**
 * What the tests need to know about the test site, and how to read what it serves.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const SUITE = join( dirname( new URL( import.meta.url ).pathname ), '..' );

export function wpCli( args ) {
	return execFileSync( 'npx', [ 'wp-env', 'run', 'cli', '--', 'wp', ...args ], { cwd: SUITE, encoding: 'utf8' } );
}

export function pages() {
	return JSON.parse( process.env.DC23_SUITE_PAGES );
}

/** The plugins the site is configured with, local overrides included. */
export function configuredPlugins() {
	const override = join( SUITE, '.wp-env.override.json' );
	const config = JSON.parse( readFileSync( existsSync( override ) ? override : join( SUITE, '.wp-env.json' ), 'utf8' ) );
	return ( config.plugins ?? JSON.parse( readFileSync( join( SUITE, '.wp-env.json' ), 'utf8' ) ).plugins ).map( ( path ) => basename( path ) );
}

// -------------------------------------------------------------------------------------------------
// PHP messages
// -------------------------------------------------------------------------------------------------

async function readLog( request ) {
	const response = await request.get( '/wp-content/debug.log' );
	// Seeding always logs, so a missing log means PHP messages would go unseen.
	if ( ! response.ok() ) {
		throw new Error( `The PHP log cannot be read: ${ response.status() }` );
	}
	return await response.text();
}

/** Marks where the PHP log is now, to read only what is logged after it. */
export async function logPosition( request ) {
	return ( await readLog( request ) ).length;
}

/**
 * PHP messages since the given position that a site owner would hold these plugins responsible for:
 * anything fatal, and anything raised from the plugins' own code.
 */
export async function phpProblemsSince( request, position ) {
	const entries = ( await readLog( request ) ).slice( position ).split( /\n(?=\[)/ ).filter( Boolean );
	return entries.filter( ( entry ) =>
		/PHP (Fatal error|Parse error)/.test( entry ) ||
		( /PHP (Warning|Notice|Deprecated)/.test( entry ) && /\/plugins\/dc23-/.test( entry ) )
	);
}

// -------------------------------------------------------------------------------------------------
// Structured data
// -------------------------------------------------------------------------------------------------

/** Every JSON-LD block on the page, parsed. */
export function structuredData( html ) {
	const blocks = [ ...html.matchAll( /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g ) ];
	return blocks.map( ( [ , json ] ) => JSON.parse( json ) );
}

function* objects( value ) {
	if ( Array.isArray( value ) ) {
		for ( const item of value ) {
			yield* objects( item );
		}
	} else if ( value && typeof value === 'object' ) {
		yield value;
		for ( const item of Object.values( value ) ) {
			yield* objects( item );
		}
	}
}

const isReference = ( object ) => '@id' in object && Object.keys( object ).length === 1;

/** Nodes by @id: anything with an @id that describes more than just that. */
export function nodes( documents ) {
	const byId = new Map();
	for ( const object of objects( documents ) ) {
		if ( '@id' in object && ! isReference( object ) ) {
			byId.set( object[ '@id' ], [ ...( byId.get( object[ '@id' ] ) ?? [] ), object ] );
		}
	}
	return byId;
}

/** @ids that the top level of a single graph lists more than once. */
export function duplicateNodes( documents ) {
	return documents.flatMap( ( document ) => {
		const ids = ( document[ '@graph' ] ?? [] ).map( ( node ) => node[ '@id' ] ).filter( Boolean );
		return [ ...new Set( ids.filter( ( id, index ) => ids.indexOf( id ) !== index ) ) ];
	} );
}

/**
 * References to things on this page or to the site itself that nothing on the page describes.
 * References to other pages are left alone: those pages describe them.
 */
export function unresolvedReferences( documents, pageUrl, homeUrl ) {
	const known = nodes( documents );
	const local = new Set( [ pageUrl, homeUrl ] );
	return [ ...objects( documents ) ]
		.filter( isReference )
		.map( ( reference ) => reference[ '@id' ] )
		.filter( ( id ) => id.includes( '#' ) && local.has( id.split( '#' )[ 0 ] ) && ! known.has( id ) );
}

const typesOf = ( node ) => [ node[ '@type' ] ].flat();

/** The types of what the page says it is about. */
export function mainEntityTypes( documents, pageUrl ) {
	const known = nodes( documents );
	const page = ( known.get( pageUrl ) ?? [] )[ 0 ];
	const linked = page?.mainEntity
		? [ page.mainEntity ].flat().map( ( entity ) => entity[ '@id' ] )
		: [ ...objects( documents ) ]
			.filter( ( object ) => ! isReference( object ) && [ object.mainEntityOfPage ].flat().some( ( owner ) => owner?.[ '@id' ] === pageUrl ) )
			.map( ( entity ) => entity[ '@id' ] );
	return linked.flatMap( ( id ) => ( known.get( id ) ?? [] ).flatMap( typesOf ) );
}
