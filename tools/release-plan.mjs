#!/usr/bin/env node
/**
 * Lists, as JSON, the plugins to release in the order they must be published: a plugin goes
 * before the plugins it refuses newer versions of, and after the plugins it needs.
 *
 * Usage: node tools/release-plan.mjs <slug>... | all
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PLUGINS_DIR = 'plugins';

const available = readdirSync( PLUGINS_DIR, { withFileTypes: true } )
	.filter( ( entry ) => entry.isDirectory() && existsSync( join( PLUGINS_DIR, entry.name, `${ entry.name }.php` ) ) )
	.map( ( entry ) => entry.name )
	.sort();

// Keyboards and copy-paste add commas and stray whitespace; neither is part of a slug.
const requested = process.argv.slice( 2 ).join( ' ' ).split( /[\s,]+/ ).filter( Boolean );
if ( requested.length === 0 ) {
	fail( 'Usage: node tools/release-plan.mjs <slug>... | all' );
}
const selected = requested.includes( 'all' ) ? available : [ ...new Set( requested ) ];
const unknown = selected.filter( ( slug ) => ! available.includes( slug ) );
if ( unknown.length ) {
	fail( `not a plugin directory: ${ unknown.join( ', ' ) }. Available: ${ available.join( ', ' ) }.` );
}

const composer = Object.fromEntries( selected.map( ( slug ) => [ slug, readJson( join( PLUGINS_DIR, slug, 'composer.json' ) ) ] ) );
const slugByPackage = new Map( selected.map( ( slug ) => [ composer[ slug ].name, slug ] ) );

// Each plugin with the plugins that have to be published before it.
const before = new Map( selected.map( ( slug ) => [ slug, new Set() ] ) );
for ( const slug of selected ) {
	for ( const name of Object.keys( composer[ slug ].require ?? {} ) ) {
		if ( slugByPackage.has( name ) ) {
			before.get( slug ).add( slugByPackage.get( name ) );
		}
	}
	for ( const name of Object.keys( composer[ slug ].conflict ?? {} ) ) {
		if ( slugByPackage.has( name ) ) {
			before.get( slugByPackage.get( name ) ).add( slug );
		}
	}
}

const order = [];
while ( order.length < selected.length ) {
	const next = selected.find( ( slug ) => ! order.includes( slug ) && [ ...before.get( slug ) ].every( ( other ) => order.includes( other ) ) );
	if ( ! next ) {
		fail( `no valid order: ${ selected.filter( ( slug ) => ! order.includes( slug ) ).join( ', ' ) } depend on each other.` );
	}
	order.push( next );
}

process.stdout.write( JSON.stringify( order ) + '\n' );

function readJson( path ) {
	return JSON.parse( readFileSync( path, 'utf8' ) );
}

function fail( message ) {
	console.error( `release-plan: ${ message }` );
	process.exit( 1 );
}
