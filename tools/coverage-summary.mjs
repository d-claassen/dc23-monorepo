#!/usr/bin/env node
/**
 * Turns a PHPUnit Clover report into a short Markdown table, so a plugin's coverage can be read on
 * the run page without downloading anything.
 *
 * Usage: node tools/coverage-summary.mjs <slug> <clover.xml>
 */
import { readFileSync } from 'node:fs';

const [ slug, cloverFile ] = process.argv.slice( 2 );
if ( ! slug || ! cloverFile ) {
	console.error( 'Usage: node tools/coverage-summary.mjs <slug> <clover.xml>' );
	process.exit( 1 );
}

// The project totals are the only metrics element that counts files.
const totals = readFileSync( cloverFile, 'utf8' ).match( /<metrics\s+files="[^>]*>/ )?.[ 0 ];
if ( ! totals ) {
	console.error( `coverage-summary: no project totals in ${ cloverFile }.` );
	process.exit( 1 );
}
const metric = ( name ) => Number( totals.match( new RegExp( `\\s${ name }="(\\d+)"` ) )?.[ 1 ] ?? 0 );

const rows = [
	[ 'Lines', metric( 'coveredstatements' ), metric( 'statements' ) ],
	[ 'Methods', metric( 'coveredmethods' ), metric( 'methods' ) ],
];

console.log( `### Code coverage: ${ slug }\n` );
console.log( '| | Covered | Total | % |' );
console.log( '|---|---:|---:|---:|' );
for ( const [ label, covered, total ] of rows ) {
	const percent = total ? ( ( 100 * covered ) / total ).toFixed( 1 ) : '–';
	console.log( `| ${ label } | ${ covered } | ${ total } | ${ percent } |` );
}
console.log( `\nThe line-by-line report is in the run's \`coverage-${ slug }\` artifact.` );
