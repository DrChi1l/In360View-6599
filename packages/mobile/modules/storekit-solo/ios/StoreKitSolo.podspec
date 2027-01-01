Pod::Spec.new do |s|
  s.name = 'StoreKitSolo'
  s.version = '1.0.0'
  s.summary = 'In360View StoreKit Solo sandbox candidate'
  s.description = 'Explicit opt-in Apple StoreKit sandbox purchase and restore'
  s.author = 'In360View'
  s.homepage = 'https://www.in360view.co.uk'
  s.license = { :type => 'Proprietary' }
  s.platforms = { :ios => '15.1' }
  s.source = { :git => 'https://github.com/DrChi1l/In360View-6599.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
