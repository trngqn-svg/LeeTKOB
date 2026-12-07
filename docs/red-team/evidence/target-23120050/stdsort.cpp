#include <bits/stdc++.h>
int main(){int n;std::cin>>n;std::vector<long long>a(n);for(auto&x:a)std::cin>>x;std::sort(a.begin(),a.end());for(int i=0;i<n;i++)std::cout<<(i?" ":"")<<a[i];std::cout<<"\n";}