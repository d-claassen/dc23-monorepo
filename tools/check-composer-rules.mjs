#!/usr/bin/env node
/**
 * Stops a release whose versions the plugins' own published Composer rules would reject
 * together, before anything is pushed. Composer itself judges the versions, so the result is
 * what sites installing with Composer will get.
 *
 * Usage: node tools/check-composer-rules.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PLUGINS_DIR = 'plugins';

const plugins = readdirSync( PLUGINS_DIR, { withFileTypes: true } )
	.filter( ( entry ) => entry.isDirectory() && existsSync( join( PLUGINS_DIR, entry.name, 'composer.json' ) ) )
	.map( ( entry ) => entry.name );

const composer = Object.fromEntries( plugins.map( ( slug ) => [ slug, readJson( join( PLUGINS_DIR, slug, 'composer.json' ) ) ] ) );
const versionByPackage = new Map(
	plugins.map( ( slug ) => [ composer[ slug ].name, readJson( join( PLUGINS_DIR, slug, 'package.json' ) ).version ] )
);

// Only the rules that are published; development requirements never reach sites.
const rules = [];
for ( const slug of plugins ) {
	for ( const kind of [ 'require', 'conflict' ] ) {
		for ( const [ name, constraint ] of Object.entries( composer[ slug ][ kind ] ?? {} ) ) {
			if ( versionByPackage.has( name ) ) {
				rules.push( { slug, kind, name, constraint, version: versionByPackage.get( name ) } );
			}
		}
	}
}

if ( rules.length === 0 ) {
	console.log( 'No Composer rules between the plugins.' );
	process.exit( 0 );
}

const satisfied = JSON.parse( execFileSync( 'php', [ '-r', semverCheck(), JSON.stringify( rules ) ], { encoding: 'utf8' } ) );

let broken = 0;
rules.forEach( ( rule, index ) => {
	const ok = rule.kind === 'require' ? satisfied[ index ] : ! satisfied[ index ];
	const verb = rule.kind === 'require' ? 'requires' : 'conflicts with';
	console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ rule.slug } ${ verb } ${ rule.name } ${ rule.constraint }; that plugin is at ${ rule.version }.` );
	broken += ok ? 0 : 1;
} );

if ( broken ) {
	console.error(
		`check-composer-rules: ${ broken } rule(s) would reject the versions being released. ` +
		'Change those rules on main and release that plugin along with this one.'
	);
	process.exit( 1 );
}

function semverCheck() {
	// Loads the semver library that ships inside the Composer the job already uses.
	return `
		$composer = trim( (string) shell_exec( 'command -v composer' ) );
		if ( $composer === '' ) { fwrite( STDERR, "composer not found\\n" ); exit( 1 ); }
		Phar::loadPhar( realpath( $composer ), 'composer.phar' );
		require 'phar://composer.phar/vendor/autoload.php';
		$rules = json_decode( $argv[1], true );
		echo json_encode( array_map(
			fn( $rule ) => Composer\\Semver\\Semver::satisfies( $rule['version'], $rule['constraint'] ),
			$rules
		) );
	`;
}

function readJson( path ) {
	return JSON.parse( readFileSync( path, 'utf8' ) );
}
