<?php
/**
 * Fills the test site with the kinds of content the plugins act on, and prints where each page
 * can be found. Running it again prints the earlier result instead of adding content twice.
 *
 * Usage: wp eval-file wp-content/dc23-suite/seed.php
 */

$seeded = get_option( 'dc23_suite_pages' );
if ( is_array( $seeded ) ) {
	echo wp_json_encode( $seeded );
	return;
}

require_once ABSPATH . 'wp-admin/includes/image.php';

wp_set_current_user( 1 );

// A personal site, as the plugins are made for.
wp_update_user(
	[
		'ID'           => 1,
		'display_name' => 'Pat Example',
		'first_name'   => 'Pat',
		'last_name'    => 'Example',
		'description'  => 'Writes software and talks about it.',
	]
);
update_user_meta( 1, 'linkedin', 'https://www.linkedin.com/in/pat-example' );
WPSEO_Options::set( 'company_or_person', 'person' );
WPSEO_Options::set( 'company_or_person_user_id', 1 );
WPSEO_Options::set( 'schema-article-type-post', 'BlogPosting' );

update_option( 'permalink_structure', '/%postname%/' );
edd_update_option( 'base_country', 'NL' );

$words = static function ( $count ) {
	return trim( str_repeat( 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do. ', (int) ceil( $count / 10 ) ) );
};
$paragraph = static function ( $text ) {
	return "<!-- wp:paragraph -->\n<p>{$text}</p>\n<!-- /wp:paragraph -->";
};
$create = static function ( array $args ) {
	$id = wp_insert_post( $args + [ 'post_status' => 'publish', 'post_author' => 1 ], true );
	if ( is_wp_error( $id ) ) {
		WP_CLI::error( $id->get_error_message() );
	}
	return $id;
};

// An image in the media library.
$image = imagecreatetruecolor( 120, 80 );
imagefill( $image, 0, 0, imagecolorallocate( $image, 40, 120, 200 ) );
ob_start();
imagepng( $image );
$upload = wp_upload_bits( 'dc23-suite.png', null, ob_get_clean() );
$image_id = wp_insert_attachment(
	[
		'post_mime_type' => 'image/png',
		'post_title'     => 'A blue rectangle',
		'post_excerpt'   => 'A blue rectangle, for testing.',
		'post_status'    => 'inherit',
	],
	$upload['file']
);
wp_update_attachment_metadata( $image_id, wp_generate_attachment_metadata( $image_id, $upload['file'] ) );
$image_url = wp_get_attachment_url( $image_id );

// Events.
$venue = tribe_venues()->set_args(
	[
		'venue'   => 'The Event Venue',
		'status'  => 'publish',
		'address' => '123 Fake Street',
		'city'    => 'Amsterdam',
		'zip'     => '1011 AB',
		'country' => 'Netherlands',
		'url'     => 'https://venue.example.com',
	]
)->create();
$organizer = tribe_organizers()->set_args(
	[
		'organizer' => 'The Event Hosters',
		'status'    => 'publish',
		'website'   => 'https://hosters.example.com',
	]
)->create();
$tea_blocks = implode(
	"\n",
	array_map(
		static fn ( $block ) => "<!-- wp:dc23-tea/{$block} /-->",
		[ 'date', 'organizer-name', 'organizer-url', 'url', 'venue-address', 'venue-name', 'venue-url' ]
	)
);
$event = tribe_events()->set_args(
	[
		'title'      => 'A conference talk',
		'content'    => $paragraph( $words( 60 ) ) . "\n" . $tea_blocks,
		'start_date' => '+2 weeks 10:00:00',
		'end_date'   => '+2 weeks 12:00:00',
		'status'     => 'publish',
		'venue'      => $venue->ID,
		'organizer'  => $organizer->ID,
		'url'        => 'https://conference.example.com',
	]
)->create();
update_post_meta( $event->ID, '_EventRole', [ 'Attending', 'Performing' ] );

// Downloads.
$software_blocks = "<!-- wp:dc23-software-downloads/application-category /-->\n<!-- wp:dc23-software-downloads/operating-system /-->";
$download = $create(
	[
		'post_type'    => 'download',
		'post_title'   => 'A desktop app',
		'post_content' => $paragraph( $words( 80 ) ) . "\n" . $software_blocks,
	]
);
update_post_meta( $download, 'edd_price', '9.99' );
update_post_meta( $download, '_SoftwareType', 'SoftwareApplication' );
update_post_meta( $download, '_dc23_software_category', 'DeveloperApplication' );
update_post_meta( $download, '_dc23_software_os', 'Linux' );
update_post_meta( $download, '_edd_refundability', 'nonrefundable' );

$variable_download = $create(
	[
		'post_type'    => 'download',
		'post_title'   => 'A plugin with licences',
		'post_content' => $paragraph( $words( 80 ) ),
	]
);
update_post_meta( $variable_download, '_variable_pricing', 1 );
update_post_meta(
	$variable_download,
	'edd_variable_prices',
	[
		1 => [ 'index' => 1, 'name' => 'Single site', 'amount' => '19.00' ],
		2 => [ 'index' => 2, 'name' => 'Unlimited sites', 'amount' => '49.00' ],
	]
);
update_post_meta( $variable_download, '_edd_refundability', 'nonrefundable' );
update_post_meta( $variable_download, '_edd_refund_window', '14' );

$checkout = (int) edd_get_option( 'purchase_page' );
if ( ! $checkout || get_post_status( $checkout ) !== 'publish' ) {
	$checkout = $create(
		[
			'post_type'    => 'page',
			'post_title'   => 'Checkout',
			'post_content' => '<!-- wp:shortcode -->[download_checkout]<!-- /wp:shortcode -->',
		]
	);
	edd_update_option( 'purchase_page', $checkout );
}

// Articles.
$category = wp_insert_term( 'Notes', 'category' );
$target   = $create(
	[
		'post_title'    => 'An earlier article',
		'post_content'  => $paragraph( $words( 300 ) ),
		'post_category' => [ $category['term_id'] ],
	]
);
$post = $create(
	[
		'post_title'    => 'An article',
		'post_category' => [ $category['term_id'] ],
		'post_content'  => implode(
			"\n",
			[
				'<!-- wp:dc23-reading-time/reading-time /-->',
				$paragraph( $words( 300 ) ),
				$paragraph( 'Read <a href="' . get_permalink( $target ) . '">the earlier article</a>, see <a href="' . get_permalink( $event->ID ) . '">the talk</a> or get <a href="' . get_permalink( $download ) . '">the app</a>.' ),
				"<!-- wp:image {\"id\":{$image_id},\"sizeSlug\":\"full\"} -->\n<figure class=\"wp-block-image size-full\"><img src=\"{$image_url}\" alt=\"\" class=\"wp-image-{$image_id}\"/><figcaption class=\"wp-element-caption\">A blue rectangle</figcaption></figure>\n<!-- /wp:image -->",
				"<!-- wp:code -->\n<pre class=\"wp-block-code\"><code>echo 'Hello';</code></pre>\n<!-- /wp:code -->",
			]
		),
	]
);
set_post_thumbnail( $post, $image_id );

// Pages.
$home = $create(
	[
		'post_type'    => 'page',
		'post_title'   => 'Home',
		'post_content' => $paragraph( 'Welcome. See <a href="' . get_permalink( $post ) . '">the latest article</a>.' )
			. "\n<!-- wp:query {\"queryId\":1,\"query\":{\"perPage\":3,\"postType\":\"post\",\"order\":\"desc\",\"orderBy\":\"date\"}} -->\n<div class=\"wp-block-query\"><!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Recent articles</h2>\n<!-- /wp:heading -->\n<!-- wp:post-template -->\n<!-- wp:post-title {\"isLink\":true} /-->\n<!-- /wp:post-template --></div>\n<!-- /wp:query -->",
	]
);
$blog = $create(
	[
		'post_type'  => 'page',
		'post_title' => 'Blog',
	]
);
update_option( 'show_on_front', 'page' );
update_option( 'page_on_front', $home );
update_option( 'page_for_posts', $blog );

$organization = home_url( '/#/schema/organization/example-company' );
$portfolio    = $create(
	[
		'post_type'    => 'page',
		'post_title'   => 'About me',
		'post_content' => implode(
			"\n",
			[
				$paragraph( $words( 40 ) ),
				'<!-- wp:dc23-portfolio/organization ' . wp_json_encode( [ 'organizationId' => $organization, 'name' => 'Example Company', 'type' => 'Organization', 'url' => 'https://company.example.com' ] ) . ' /-->',
				'<!-- wp:dc23-portfolio/experience ' . wp_json_encode( [ 'roleName' => 'Senior Developer', 'organizationId' => $organization, 'startDate' => '2020-01-01' ] ) . ' /-->',
				'<!-- wp:dc23-portfolio/education ' . wp_json_encode( [ 'degree' => 'Computer Science', 'organizationId' => $organization, 'startDate' => '2010-09-01', 'endDate' => '2014-07-01' ] ) . ' /-->',
				'<!-- wp:dc23-portfolio/skill ' . wp_json_encode( [ 'name' => 'PHP', 'description' => 'Server-side development.' ] ) . ' /-->',
				'<!-- wp:dc23-portfolio/socials /-->',
			]
		),
	]
);
update_post_meta( $portfolio, '_dc23_portfolio_user_id', 1 );
WPSEO_Meta::set_value( 'schema_page_type', 'ProfilePage', $portfolio );

// Saving again lets Yoast SEO record the links between content that now all exists.
foreach ( [ $target, $download, $variable_download, $event->ID, $post, $home, $portfolio, $checkout ] as $id ) {
	wp_update_post( [ 'ID' => $id ] );
}
flush_rewrite_rules();

$pages = [
	'front page'               => home_url( '/' ),
	'blog index'               => get_permalink( $blog ),
	'article'                  => get_permalink( $post ),
	'category archive'         => get_term_link( $category['term_id'], 'category' ),
	'author archive'           => get_author_posts_url( 1 ),
	'portfolio page'           => get_permalink( $portfolio ),
	'download'                 => get_permalink( $download ),
	'download with variations' => get_permalink( $variable_download ),
	'checkout'                 => get_permalink( $checkout ),
	'event'                    => get_permalink( $event->ID ),
	'event archive'            => tribe_get_events_link(),
];
update_option( 'dc23_suite_pages', $pages );
// Marks where the PHP log begins, and proves to the tests that it is written.
error_log( 'DC23 suite: seeded ' . count( $pages ) . ' pages.' );
echo wp_json_encode( $pages );
