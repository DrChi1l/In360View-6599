require "xcodeproj"
require "pathname"
root = Pathname.new(__dir__).realpath
out = Pathname.new(ARGV.fetch(0)).expand_path
abort "Output directory must be new" if out.exist?
out.mkpath
project_path = out.join("StoreKitQA.xcodeproj")
project = Xcodeproj::Project.new(project_path.to_s)
host = project.new_target(:application, "StoreKitQA", :ios, "17.0")
tests = project.new_target(:unit_test_bundle, "StoreKitQATests", :ios, "17.0")
host_source = project.main_group.new_file(root.join("StoreKitQAHost.swift").to_s)
test_source = project.main_group.new_file(root.join("StoreKitLocalTests.swift").to_s)
policy = project.main_group.new_file(root.join("../../modules/storekit-solo/ios/StoreKitSoloPolicy.swift").realpath.to_s)
fixture = project.main_group.new_file(root.join("SoloLocalQA.storekit").to_s)
host.add_file_references([host_source])
tests.add_file_references([test_source, policy])
tests.resources_build_phase.add_file_reference(fixture, true)
tests.add_dependency(host)
[host, tests].each do |target|
  target.build_configurations.each do |configuration|
    settings = configuration.build_settings
    settings["PRODUCT_BUNDLE_IDENTIFIER"] = target == host ? "uk.co.in360view.qa.storekit" : "uk.co.in360view.qa.storekit.tests"
    settings["GENERATE_INFOPLIST_FILE"] = "YES"
    settings["SWIFT_VERSION"] = "5.0"
    settings["CODE_SIGNING_ALLOWED"] = "NO"
    settings["CODE_SIGNING_REQUIRED"] = "NO"
    settings["SDKROOT"] = "iphonesimulator"
    settings["SUPPORTED_PLATFORMS"] = "iphonesimulator"
    if target == host
      settings["INFOPLIST_KEY_UILaunchScreen_Generation"] = "YES"
    else
      settings["TEST_HOST"] = "$(BUILT_PRODUCTS_DIR)/StoreKitQA.app/StoreKitQA"
      settings["BUNDLE_LOADER"] = "$(TEST_HOST)"
    end
  end
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(host)
scheme.add_build_target(tests, false)
scheme.add_test_target(tests)
scheme.set_launch_target(host)
scheme.save_as(project_path.to_s, "StoreKitQA", true)
puts project_path
