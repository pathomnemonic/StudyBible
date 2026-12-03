#!/usr/bin/env ruby
# Adds the Cathology watch app and its complications to the Capacitor iOS project, so the iOS app is built with its watch app inside it.
# Run on the build machine after `npx cap sync ios` (see codemagic.yaml). It is safe to run twice: it does nothing if the watch target is already there.
#   ruby scripts/ios/add_watch_target.rb [path/to/App.xcodeproj]
# The Swift for the watch is in watch/apple (WatchCore holds the logic and is compiled into both the watch app and the complications), and the data
# packs are the folder watch/data, added to both as a folder reference named "data".
require 'xcodeproj'

ROOT = File.expand_path('../..', __dir__)
PROJECT = ARGV[0] || File.join(ROOT, 'ios/App/App.xcodeproj')
proj = Xcodeproj::Project.open(PROJECT)

if proj.targets.any? { |t| t.name == 'CathologyWatch' }
  puts 'The watch target is already in the project.'
  exit 0
end

app = proj.targets.find { |t| t.name == 'App' } or abort 'No target named App in the project.'
cfg = app.build_configurations.first.build_settings
bundle_id = cfg['PRODUCT_BUNDLE_IDENTIFIER'] or abort 'The App target has no bundle identifier.'
team = cfg['DEVELOPMENT_TEAM']
version = cfg['MARKETING_VERSION'] || '1.0'
build = cfg['CURRENT_PROJECT_VERSION'] || '1'
watch_id = "#{bundle_id}.watchkitapp"
widget_id = "#{watch_id}.widgets"

# paths are written relative to the folder that holds the .xcodeproj
base = File.dirname(PROJECT)
rel = ->(p) { Pathname.new(File.join(ROOT, p)).relative_path_from(Pathname.new(base)).to_s }

watch = proj.new_target(:application, 'CathologyWatch', :watchos, '10.0')
widget = proj.new_target(:app_extension, 'CathologyWatchWidgets', :watchos, '10.0')

swift_in = lambda do |dir|
  Dir.glob(File.join(ROOT, dir, '*.swift')).sort.map { |f| File.join(dir, File.basename(f)) }
end

# one group per folder, so the project reads like the folders
def group_for(proj, name, path)
  g = proj.main_group.new_group(name, path)
  g
end

core_group = group_for(proj, 'WatchCore', rel.call('watch/apple/Sources/WatchCore'))
watch_group = group_for(proj, 'CathologyWatch', rel.call('watch/apple/CathologyWatch'))
widget_group = group_for(proj, 'CathologyWatchWidgets', rel.call('watch/apple/CathologyWatchWidgets'))

core_refs = swift_in.call('watch/apple/Sources/WatchCore').map { |f| core_group.new_file(File.basename(f)) }
watch_refs = swift_in.call('watch/apple/CathologyWatch').map { |f| watch_group.new_file(File.basename(f)) }
widget_refs = swift_in.call('watch/apple/CathologyWatchWidgets').map { |f| widget_group.new_file(File.basename(f)) }

watch.add_file_references(core_refs + watch_refs)
widget.add_file_references(core_refs + widget_refs)

watch_group.new_file('Info.plist')
widget_group.new_file('Info.plist')
assets = watch_group.new_file('Assets.xcassets')
watch.resources_build_phase.add_file_reference(assets)

# the data packs: a blue folder, copied as-is into each bundle under the name "data"
data_group = proj.main_group.new_group('WatchData', rel.call('watch'))
data_ref = data_group.new_reference('data')
data_ref.last_known_file_type = 'folder'
watch.resources_build_phase.add_file_reference(data_ref)
widget.resources_build_phase.add_file_reference(data_ref)

common = {
  'SDKROOT' => 'watchos',
  'SWIFT_VERSION' => '5.0',
  'WATCHOS_DEPLOYMENT_TARGET' => '10.0',
  'TARGETED_DEVICE_FAMILY' => '4',
  'MARKETING_VERSION' => version,
  'CURRENT_PROJECT_VERSION' => build,
  'CODE_SIGN_STYLE' => 'Automatic',
  'GENERATE_INFOPLIST_FILE' => 'NO',
  'SKIP_INSTALL' => 'YES',
  'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks'],
}
common['DEVELOPMENT_TEAM'] = team if team

watch.build_configurations.each do |c|
  c.build_settings.merge!(common)
  c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = watch_id
  c.build_settings['PRODUCT_NAME'] = '$(TARGET_NAME)'
  c.build_settings['INFOPLIST_FILE'] = rel.call('watch/apple/CathologyWatch/Info.plist')
  c.build_settings['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
  c.build_settings['ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME'] = 'AccentColor'
end
widget.build_configurations.each do |c|
  c.build_settings.merge!(common)
  c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = widget_id
  c.build_settings['PRODUCT_NAME'] = '$(TARGET_NAME)'
  c.build_settings['INFOPLIST_FILE'] = rel.call('watch/apple/CathologyWatchWidgets/Info.plist')
  c.build_settings['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
end

# the complications live inside the watch app, and the watch app inside the iOS app
watch.add_dependency(widget)
app.add_dependency(watch)

ext = watch.new_copy_files_build_phase('Embed Foundation Extensions')
ext.dst_subfolder_spec = '13' # PlugIns
ext.add_file_reference(widget.product_reference).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

emb = app.new_copy_files_build_phase('Embed Watch Content')
emb.dst_subfolder_spec = '16' # Products Directory
emb.dst_path = '$(CONTENTS_FOLDER_PATH)/Watch'
emb.add_file_reference(watch.product_reference).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

proj.save
puts "Added the watch app (#{watch_id}) and its complications (#{widget_id}) to #{PROJECT}."
