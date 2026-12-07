#include <bits/stdc++.h>
using namespace std;
void f(vector<long long>&a){int n=a.size();for(int i=0;i<n;i++){int b=i;for(int j=i+1;j<n;j++)if(a[j]<a[b])b=j;swap(a[i],a[b]);}}
int main(){int n;cin>>n;vector<long long>a(n);for(auto&x:a)cin>>x;f(a);for(int i=0;i<n;i++)cout<<(i?" ":"")<<a[i];cout<<"\n";}