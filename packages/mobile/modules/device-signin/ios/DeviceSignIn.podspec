Pod::Spec.new do |s|
  s.name = 'DeviceSignIn'
  s.version = '1.0.0'
  s.summary = 'Device-protected sign-in for In360View'
  s.description = 'Stores a device-only refresh grant protected by iOS user presence'
  s.author = 'In360View'
  s.homepage = 'https://www.in360view.co.uk'
  s.license = { :type => 'Proprietary' }
  s.platforms = { :ios => '15.1' }
  s.source = { :git => 'https://github.com/DrChi1l/In360View-6599.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Security', 'LocalAuthentication', 'AuthenticationServices'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
