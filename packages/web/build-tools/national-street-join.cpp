// Offline join of ONSUD and Ordnance Survey open geography. Inputs are trusted local
// archives from the pinned-source wrapper. Output contains only postcode and road names.
#include <algorithm>
#include <array>
#include <charconv>
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <unordered_map>
#include <vector>

using Key = std::uint64_t;
using Id = std::uint32_t;
using Row = std::pair<Key, Id>;

static std::string shell_arg(std::string_view v) {
  std::string q = "'";
  for (char c : v) q += c == '\'' ? "'\\''" : std::string(1, c);
  return q + "'";
}

template<class F> static void zip_rows(const std::string &path, const char *member, F sink) {
  const auto command = "unzip -p " + shell_arg(path) + " " + shell_arg(member);
  auto *f = popen(command.c_str(), "r");
  if (!f) throw std::runtime_error("Could not read archive");
  std::vector<char> buffer(65536);
  setvbuf(f, buffer.data(), _IOFBF, buffer.size());
  char *line = nullptr;
  std::size_t cap = 0;
  ssize_t len;
  while ((len = getline(&line, &cap, f)) >= 0) sink(std::string_view(line, len));
  free(line);
  if (pclose(f) != 0) throw std::runtime_error("Could not extract required CSV");
}

template<std::size_t N> static std::array<std::string_view,N> prefix(std::string_view row) {
  std::array<std::string_view,N> fields{};
  for (auto &value : fields) {
    auto comma = row.find(',');
    value = row.substr(0, comma);
    if (comma == std::string_view::npos) break;
    row.remove_prefix(comma + 1);
  }
  return fields;
}

static Key number(std::string_view s) {
  if (s.substr(0,4) == "osgb") s.remove_prefix(4);
  Key n = 0;
  const auto r = std::from_chars(s.data(), s.data() + s.size(), n);
  return r.ec == std::errc{} && r.ptr == s.data() + s.size() ? n : 0;
}

static Key postcode(std::string_view s) {
  Key n = 0;
  for (unsigned char c : s) {
    if (c == ' ' || c == '\r' || c == '\n') continue;
    if (c >= '0' && c <= '9') n = n * 37 + c - '0' + 1;
    else if (c >= 'A' && c <= 'Z') n = n * 37 + c - 'A' + 11;
    else return 0;
  }
  return n;
}

int main(int argc, char **argv) {
  if (argc != 6 && !(argc == 7 && std::string_view(argv[6]) == "--usrn")) {
    std::cerr << "Usage: national-street-join current.tsv road-names.tsv ONSUD.zip named-links.zip premise-links.zip\n";
    return 1;
  }
  try {
    const bool usrn = argc == 7;
    std::ios::sync_with_stdio(false);
    std::vector<std::string> codes(1), names(1);
    std::unordered_map<Key,Id> code_ids;
    std::unordered_map<std::string,Id> name_ids;
    std::unordered_map<Key,Id> roads;
    std::string line;
    {
      std::ifstream file(argv[1]);
      while (std::getline(file,line)) {
        const auto key = postcode(line);
        if (key && code_ids.emplace(key,codes.size()).second) codes.push_back(line);
      }
      if (codes.size() < 100) throw std::runtime_error("Not enough verified GB postcodes");
    }
    {
      std::ifstream file(argv[2]);
      while (std::getline(file,line)) {
        const auto sep = line.find('\t');
        if (sep == std::string::npos) continue;
        const auto id = number(std::string_view(line).substr(0,sep));
        auto name = line.substr(sep+1);
        if (!id || name.empty()) continue;
        const auto [it,new_name] = name_ids.emplace(name,names.size());
        if (new_name) names.push_back(std::move(name));
        roads.try_emplace(id,it->second);
      }
      if (roads.empty()) throw std::runtime_error("Missing open road names");
    }
    std::unordered_map<Key,Id> links;
    links.reserve(5500000);
    zip_rows(argv[4], "*.csv", [&](auto row) {
      const auto f = prefix<5>(row);
      const auto it = roads.find(number(f[usrn ? 1 : 4]));
      const auto link = number(f[usrn ? 4 : 1]);
      if (link && it != roads.end()) links.try_emplace(link,it->second);
    });
    roads.clear(); roads.rehash(0);
    std::cerr << links.size() << " named road links\n";

    // 22 bits cover 4,194,303 postcode IDs; 42 cover the identifier range.
    constexpr Key shift=22, cut=(Key{1}<<shift)-1;
    if (codes.size() > cut) throw std::runtime_error("Postcode index too large");
    std::vector<Key> uprn;
    uprn.reserve(44000000);
    zip_rows(argv[3], "Data/*.csv", [&](auto row) {
      const auto f=prefix<4>(row);
      const auto id=number(f[0]);
      if (!id) return;
      if (id >= (Key{1} << 42)) throw std::runtime_error("Identifier exceeds packing range");
      const auto code=code_ids.find(postcode(f[3]));
      if (code != code_ids.end()) uprn.push_back((id<<shift)|code->second);
    });
    std::sort(uprn.begin(),uprn.end());
    std::cerr << uprn.size() << " premises with current open GB postcodes\n";
    if (uprn.empty() || links.empty()) throw std::runtime_error("Incompatible source archives");

    std::vector<Key> pairs;
    pairs.reserve(uprn.size());
    zip_rows(argv[5], "*.csv", [&](auto row) {
      const auto f=prefix<5>(row);
      const auto it=links.find(number(f[4]));
      const auto id=number(f[1]);
      if (!id || it==links.end() || id >= (Key{1}<<42)) return;
      const auto p=std::lower_bound(uprn.begin(),uprn.end(),id<<shift);
      if (p!=uprn.end() && (*p>>shift)==id)
        pairs.push_back(((*p&cut)<<32)|it->second);
    });
    std::sort(pairs.begin(),pairs.end());
    pairs.erase(std::unique(pairs.begin(),pairs.end()),pairs.end());
    std::size_t covered=0;
    Key last=0;
    for (auto p:pairs) {
      const Key code = p>>32;
      if (code!=last) { ++covered; last=code; }
      std::cout << codes[code] << '\t' << names[static_cast<Id>(p)] << '\n';
    }
    std::cerr << covered << "/" << codes.size()-1 << " current GB postcodes with a named road\n";
  } catch (const std::exception &e) { std::cerr << e.what() << '\n'; return 2; }
}
