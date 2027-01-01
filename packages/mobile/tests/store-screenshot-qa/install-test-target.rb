# Add a simulator-only UI test bundle to Expo's generated Xcode project.
# Run AFTER CocoaPods installation; leave the original release scheme unchanged.
require 'xcodeproj'
require 'fileutils'

project_path, swift_source = ARGV
abort 'Expected generated Xcode project and test Swift source' unless project_path && swift_source
project = Xcodeproj::Project.open(project_path)
applications = project.targets.select { |t| t.product_type == 'com.apple.product-type.application' }
abort 'Expected exactly one In360View application target' unless applications.size == 1
app = applications.first
name = 'AppStoreScreenshotQA'
abort 'Screenshot test target already installed' if project.targets.any? { |t| t.name == name }

test_dir = File.join(File.dirname(project_path), name)
FileUtils.mkdir_p(test_dir)
source_name = 'StoreScreenshotTests.swift'
FileUtils.cp(swift_source, File.join(test_dir, source_name))
group = project.main_group.new_group(name, name)
ref = group.new_file(source_name)

target = project.new_target(:ui_test_bundle, name, :ios, '15.1', nil, :swift)
target.add_file_references([ref])
target.add_dependency(app)
target.build_configurations.each do |config|
  config.build_settings.merge!({
    'PRODUCT_BUNDLE_IDENTIFIER' => 'uk.co.in360view.app.screenshotqa',
    'PRODUCT_NAME' => '$(TARGET_NAME)',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'TEST_TARGET_NAME' => app.name,
    'SWIFT_VERSION' => '5.0',
    'TARGETED_DEVICE_FAMILY' => '1,2',
    'SUPPORTED_PLATFORMS' => 'iphonesimulator',
    'CODE_SIGNING_ALLOWED' => 'NO',
    'LD_RUNPATH_SEARCH_PATHS' => '$(inherited) @executable_path/Frameworks @loader_path/Frameworks',
  })
end
project.root_object.attributes['TargetAttributes'] ||= {}
project.root_object.attributes['TargetAttributes'][target.uuid] ||= {}
project.root_object.attributes['TargetAttributes'][target.uuid]['TestTargetID'] = app.uuid
project.save

scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(app, target, launch_target: true)
scheme.test_action.build_configuration = 'Release'
scheme.save_as(project.path, name, true)
