#!/usr/bin/env node
/**
 * Puts every plugin of this repository on the test site in the form a release delivers it.
 * Plugins that have not been built yet are built first.
 *
 * Usage: node install-plugins.mjs [--rebuild]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const SUITE = dirname( new URL( import.meta.url ).pathname );
const ROOT = resolve( SUITE, '..' );
const target = join( SUITE, 'plugins' );
const rebuild = process.argv.includes( '--rebuild' );

const slugs = readdirSync( join( ROOT, 'plugins' ), { withFileTypes: true } )
	.filter( ( entry ) => entry.isDirectory() && existsSync( join( ROOT, 'plugins', entry.name, 'composer.json' ) ) )
	.map( ( entry ) => entry.name );

rmSync( target, { recursive: true, force: true } );
mkdirSync( target, { recursive: true } );

for ( const slug of slugs ) {
	const zip = join( ROOT, 'dist', `${ slug }.zip` );
	if ( rebuild || ! existsSync( zip ) ) {
		execFileSync( 'node', [ join( ROOT, 'tools', 'build-plugin.mjs' ), slug ], { cwd: ROOT, stdio: 'inherit' } );
	}
	execFileSync( 'unzip', [ '-q', zip, '-d', target ], { stdio: 'inherit' } );
	console.log( `Installed ${ slug } from ${ zip }` );
}
